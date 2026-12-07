const crypto = require("node:crypto");
const admin = require("firebase-admin");
const Razorpay = require("razorpay");
const { GoogleGenAI } = require("@google/genai");
const { defineSecret } = require("firebase-functions/params");
const { HttpsError, onCall } = require("firebase-functions/v2/https");

admin.initializeApp();

const db = admin.firestore();
const razorpayKeyId = defineSecret("RAZORPAY_KEY_ID");
const razorpayKeySecret = defineSecret("RAZORPAY_KEY_SECRET");
const geminiApiKey = defineSecret("GEMINI_API_KEY");
const callableOptions = {
  region: "asia-south1",
  secrets: [razorpayKeyId, razorpayKeySecret],
  maxInstances: 5
};
const geminiCallableOptions = {
  region: "asia-south1",
  secrets: [geminiApiKey],
  maxInstances: 5
};
const fullRefund = async (gateway, paymentId, amount, receipt, notes) => {
  const existing = await gateway.refunds.all({ payment_id: paymentId });
  const refunds = existing.items || [];
  const priorRefund = refunds.find(refund => refund.receipt === receipt);
  if (priorRefund) return priorRefund;
  const alreadyRefunded = refunds.reduce((total, refund) => total + Number(refund.amount || 0), 0);
  const remaining = amount - alreadyRefunded;
  if (remaining <= 0) return refunds[0];
  return gateway.payments.refund(paymentId, { amount: remaining, receipt, notes });
};

async function refundUnregisteredPayment(gateway, orderRef, paymentId, amount, orderId, eventId, uid, reason) {
  await orderRef.update({
    status: "refund_processing",
    refundReason: reason,
    refundStartedAt: admin.firestore.FieldValue.serverTimestamp()
  });
  try {
    const refund = await fullRefund(gateway, paymentId, amount, getReceipt(orderId), { orderId, eventId, uid });
    await orderRef.update({
      status: "refunded",
      refundId: refund.id,
      refundStatus: refund.status || "pending",
      refundedAt: admin.firestore.FieldValue.serverTimestamp()
    });
  } catch (error) {
    console.error("Could not refund a payment that could not be registered.", error);
    await orderRef.update({ status: "refund_failed" });
    throw new HttpsError("internal", "The payment was received but its full refund could not be requested. Contact support.");
  }
  throw new HttpsError("failed-precondition", `${reason} A full refund has been requested.`);
}

function getGateway() {
  return new Razorpay({
    key_id: razorpayKeyId.value(),
    key_secret: razorpayKeySecret.value()
  });
}

function requireUser(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in before booking an event.");
  return request.auth.uid;
}

function requireEventId(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(value)) {
    throw new HttpsError("invalid-argument", "A valid event is required.");
  }
  return value;
}

function getReceipt(seed) {
  return crypto.createHash("sha256").update(seed).digest("hex").slice(0, 40);
}

function isRecent(timestamp, milliseconds = 2 * 60 * 1000) {
  return Date.now() - (timestamp?.toMillis?.() || 0) < milliseconds;
}

function verifySignature(orderId, paymentId, signature) {
  if (typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = crypto
    .createHmac("sha256", razorpayKeySecret.value())
    .update(`${orderId}|${paymentId}`)
    .digest();
  const supplied = Buffer.from(signature, "hex");
  return supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
}

async function cancelFreeRegistration(registrationRef, eventRef) {
  return db.runTransaction(async transaction => {
    const [registrationSnapshot, eventSnapshot] = await Promise.all([
      transaction.get(registrationRef),
      transaction.get(eventRef)
    ]);
    if (!registrationSnapshot.exists() || registrationSnapshot.data().status === "cancelled") return;
    if (!eventSnapshot.exists()) throw new HttpsError("not-found", "This event is no longer available.");
    transaction.update(registrationRef, { status: "cancelled" });
    transaction.update(eventRef, {
      attendees: Math.max(0, Number(eventSnapshot.data().attendees) - 1)
    });
  });
}

async function refundAndCancelRegistration(gateway, registrationRef, eventRef) {
  const claim = await db.runTransaction(async transaction => {
    const [registrationSnapshot, eventSnapshot] = await Promise.all([
      transaction.get(registrationRef),
      transaction.get(eventRef)
    ]);
    if (!registrationSnapshot.exists() || registrationSnapshot.data().status === "cancelled") {
      return { done: true };
    }
    if (!eventSnapshot.exists()) throw new HttpsError("not-found", "This event is no longer available.");
    const registration = registrationSnapshot.data();
    if (!registration.paymentId || !Number(registration.paidAmount)) {
      transaction.update(registrationRef, { status: "cancelled" });
      transaction.update(eventRef, {
        attendees: Math.max(0, Number(eventSnapshot.data().attendees) - 1)
      });
      return { done: true };
    }
    if (registration.refundStatus === "processing" && isRecent(registration.refundStartedAt)) {
      return { pending: true };
    }
    transaction.update(registrationRef, {
      refundStatus: "processing",
      refundStartedAt: admin.firestore.FieldValue.serverTimestamp()
    });
    return {
      paymentId: registration.paymentId,
      paidAmount: Number(registration.paidAmount),
      receipt: getReceipt(registrationRef.id),
      registration
    };
  });

  if (claim.done) return { done: true };
  if (claim.pending) throw new HttpsError("failed-precondition", "A refund is already being processed. Please check again shortly.");

  let refund;
  try {
    refund = await fullRefund(gateway, claim.paymentId, claim.paidAmount, claim.receipt, {
      registrationId: registrationRef.id,
      eventId: eventRef.id
    });
  } catch (error) {
    console.error("Razorpay refund request failed.", error);
    await registrationRef.update({ refundStatus: "failed" });
    throw new HttpsError("internal", "The registration was not cancelled because its full refund could not be requested. Please retry.");
  }

  await db.runTransaction(async transaction => {
    const [registrationSnapshot, eventSnapshot] = await Promise.all([
      transaction.get(registrationRef),
      transaction.get(eventRef)
    ]);
    if (!registrationSnapshot.exists() || registrationSnapshot.data().status === "cancelled") return;
    if (!eventSnapshot.exists()) throw new HttpsError("not-found", "This event is no longer available.");
    transaction.update(registrationRef, {
      status: "cancelled",
      refundId: refund.id,
      refundStatus: refund.status || "pending",
      refundedAt: admin.firestore.FieldValue.serverTimestamp()
    });
    transaction.update(eventRef, {
      attendees: Math.max(0, Number(eventSnapshot.data().attendees) - 1)
    });
  });
  return { done: true, refundStatus: refund.status || "pending" };
}

exports.createRazorpayOrder = onCall(callableOptions, async request => {
  const uid = requireUser(request);
  const eventId = requireEventId(request.data?.eventId);
  const keyId = razorpayKeyId.value();
  if (!keyId.startsWith("rzp_test_")) {
    throw new HttpsError("failed-precondition", "Only Razorpay test keys are enabled for this checkout.");
  }

  const eventRef = db.collection("events").doc(eventId);
  const [eventSnapshot, registrationSnapshot] = await Promise.all([
    eventRef.get(),
    db.collection("registrations").doc(`${eventId}_${uid}`).get()
  ]);
  if (!eventSnapshot.exists) throw new HttpsError("not-found", "This event is no longer available.");
  const event = eventSnapshot.data();
  if (event.cancelled) throw new HttpsError("failed-precondition", "This event has been cancelled.");
  if (Number(event.attendees) >= Number(event.capacity)) {
    throw new HttpsError("failed-precondition", "Sorry, this event has just filled up.");
  }
  if (registrationSnapshot.exists && registrationSnapshot.data().status !== "cancelled") {
    throw new HttpsError("already-exists", "You are already registered for this event.");
  }
  const amount = Math.round(Number(event.price) * 100);
  if (!Number.isSafeInteger(amount) || amount < 100 || amount >= 50000) {
    throw new HttpsError("failed-precondition", "This event does not have a valid paid ticket price.");
  }

  let order;
  try {
    order = await getGateway().orders.create({
      amount,
      currency: "INR",
      receipt: crypto.randomUUID().replace(/-/g, ""),
      notes: { eventId, uid }
    });
    await db.collection("paymentOrders").doc(order.id).create({
      uid,
      eventId,
      amount,
      currency: "INR",
      status: "created",
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });
  } catch (error) {
    console.error("Could not create Razorpay order.", error);
    throw new HttpsError("internal", "Could not start secure checkout. Please try again.");
  }

  return { orderId: order.id, amount, currency: "INR", keyId };
});

exports.verifyRazorpayPayment = onCall(callableOptions, async request => {
  const uid = requireUser(request);
  const eventId = requireEventId(request.data?.eventId);
  const { orderId, paymentId, signature } = request.data || {};
  const name = typeof request.data?.name === "string" ? request.data.name.trim() : "";
  if (typeof orderId !== "string" || typeof paymentId !== "string" || !name || name.length > 60) {
    throw new HttpsError("invalid-argument", "Payment details or attendee name are invalid.");
  }

  const orderRef = db.collection("paymentOrders").doc(orderId);
  const orderSnapshot = await orderRef.get();
  if (!orderSnapshot.exists) throw new HttpsError("not-found", "This checkout order could not be found.");
  const orderData = orderSnapshot.data();
  if (orderData.uid !== uid || orderData.eventId !== eventId) {
    throw new HttpsError("permission-denied", "This checkout order does not belong to your account.");
  }
  if (orderData.status === "registered") return { registered: true };
  if (orderData.status === "refunded") {
    throw new HttpsError("failed-precondition", "This payment has already been refunded.");
  }
  if (orderData.status === "refund_processing" && isRecent(orderData.refundStartedAt)) {
    throw new HttpsError("failed-precondition", "A full refund is being processed for this payment.");
  }
  if (!verifySignature(orderId, paymentId, signature)) {
    throw new HttpsError("permission-denied", "Razorpay payment verification failed.");
  }

  const gateway = getGateway();
  let payment;
  try {
    const providerOrder = await gateway.orders.fetch(orderId);
    if (providerOrder.amount !== orderData.amount
      || providerOrder.currency !== "INR"
      || providerOrder.notes?.eventId !== eventId
      || providerOrder.notes?.uid !== uid) {
      throw new HttpsError("permission-denied", "Checkout order details do not match.");
    }
    payment = await gateway.payments.fetch(paymentId);
    if (payment.order_id !== orderId || payment.amount !== orderData.amount || payment.currency !== "INR") {
      throw new HttpsError("permission-denied", "Payment details do not match the event order.");
    }
    if (payment.status === "refunded") {
      const refunds = await gateway.refunds.all({ payment_id: paymentId });
      const refund = refunds.items?.[0];
      await orderRef.update({
        status: "refunded",
        refundId: refund?.id || null,
        refundStatus: refund?.status || "processed",
        refundedAt: admin.firestore.FieldValue.serverTimestamp()
      });
      throw new HttpsError("failed-precondition", "This payment has already been refunded and cannot be registered.");
    }
    if (payment.status === "authorized") {
      payment = await gateway.payments.capture(paymentId, orderData.amount, "INR");
    }
    if (payment.status !== "captured") {
      throw new HttpsError("failed-precondition", "Razorpay has not captured this payment.");
    }
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    console.error("Could not verify Razorpay payment status.", error);
    throw new HttpsError("internal", "Could not verify the payment with Razorpay. Please try again.");
  }

  const eventRef = db.collection("events").doc(eventId);
  const registrationRef = db.collection("registrations").doc(`${eventId}_${uid}`);
  let result;
  try {
    result = await db.runTransaction(async transaction => {
      const [latestOrder, eventSnapshot, registrationSnapshot] = await Promise.all([
        transaction.get(orderRef),
        transaction.get(eventRef),
        transaction.get(registrationRef)
      ]);
      if (latestOrder.data()?.status === "registered") return { registered: true };
      if (latestOrder.data()?.status === "refunded") return { refunded: true };
      if (latestOrder.data()?.status === "refund_processing" && isRecent(latestOrder.data()?.refundStartedAt)) {
        return { refundPending: true };
      }
      const event = eventSnapshot.exists ? eventSnapshot.data() : null;
      const registration = registrationSnapshot.exists ? registrationSnapshot.data() : null;
      let refundReason = "";
      if (!event) refundReason = "The event is no longer available.";
      else if (event.cancelled) refundReason = "The event was cancelled.";
      else if (Math.round(Number(event.price) * 100) !== orderData.amount) refundReason = "The ticket price changed during checkout.";
      else if (Number(event.attendees) >= Number(event.capacity)) refundReason = "The event just filled up.";
      else if (registration && registration.status !== "cancelled") refundReason = "You are already registered for this event.";

      if (refundReason) {
        transaction.update(orderRef, {
          status: "refund_processing",
          refundReason,
          refundStartedAt: admin.firestore.FieldValue.serverTimestamp()
        });
        return { refundReason };
      }
      transaction.set(registrationRef, {
        eventId,
        eventTitle: event.title,
        attendeeUid: uid,
        organizerUid: event.ownerUid,
        name,
        email: request.auth.token.email,
        status: "registered",
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        paymentId,
        paidAmount: payment.amount,
        currency: payment.currency,
        paymentStatus: "captured"
      });
      transaction.update(eventRef, { attendees: Number(event.attendees) + 1 });
      transaction.update(orderRef, {
        status: "registered",
        paymentId,
        registeredAt: admin.firestore.FieldValue.serverTimestamp()
      });
      return { registered: true };
    });
  } catch (error) {
    const savedRegistration = await registrationRef.get();
    if (savedRegistration.exists
      && savedRegistration.data().status === "registered"
      && savedRegistration.data().paymentId === paymentId) {
      return { registered: true };
    }
    console.error("Could not save a paid event registration.", error);
    await refundUnregisteredPayment(
      gateway,
      orderRef,
      paymentId,
      payment.amount,
      orderId,
      eventId,
      uid,
      "Registration could not be saved."
    );
  }

  if (result.registered) return { registered: true };
  if (result.refunded) {
    throw new HttpsError("failed-precondition", "This payment has already been refunded.");
  }
  if (result.refundPending) {
    throw new HttpsError("failed-precondition", "Your full refund is being processed. Please check My events shortly.");
  }
  if (result.refundReason) {
    await refundUnregisteredPayment(
      gateway,
      orderRef,
      paymentId,
      payment.amount,
      orderId,
      eventId,
      uid,
      result.refundReason
    );
  }
  throw new HttpsError("internal", "Could not complete the event registration.");
});

exports.cancelRegistration = onCall(callableOptions, async request => {
  const uid = requireUser(request);
  const eventId = requireEventId(request.data?.eventId);
  const registrationRef = db.collection("registrations").doc(`${eventId}_${uid}`);
  const registrationSnapshot = await registrationRef.get();
  if (!registrationSnapshot.exists) throw new HttpsError("not-found", "Your registration could not be found.");
  if (registrationSnapshot.data().attendeeUid !== uid) {
    throw new HttpsError("permission-denied", "You can only cancel your own registration.");
  }
  const eventRef = db.collection("events").doc(eventId);
  const registration = registrationSnapshot.data();
  if (registration.status === "cancelled") return { cancelled: true };
  if (!registration.paymentId || !Number(registration.paidAmount)) {
    await cancelFreeRegistration(registrationRef, eventRef);
    return { cancelled: true, refunded: false };
  }
  const result = await refundAndCancelRegistration(getGateway(), registrationRef, eventRef);
  return { cancelled: true, refunded: Boolean(result.refundStatus), refundStatus: result.refundStatus };
});

exports.cancelEvent = onCall(callableOptions, async request => {
  const uid = requireUser(request);
  const eventId = requireEventId(request.data?.eventId);
  const eventRef = db.collection("events").doc(eventId);
  const profileSnapshot = await db.collection("users").doc(uid).get();
  const eventSnapshot = await eventRef.get();
  if (!profileSnapshot.exists || !eventSnapshot.exists) {
    throw new HttpsError("not-found", "The event or your account profile could not be found.");
  }
  const role = profileSnapshot.data().role;
  const initialEvent = eventSnapshot.data();
  if (role !== "admin" && !(role === "organizer" && initialEvent.ownerUid === uid)) {
    throw new HttpsError("permission-denied", "You do not have permission to cancel this event.");
  }
  if (initialEvent.cancelled && !initialEvent.refundPending) return { cancelled: true };
  await eventRef.update({ cancelled: true, refundPending: true });

  try {
    const registrations = await db.collection("registrations").where("eventId", "==", eventId).get();
    const gateway = getGateway();
    for (const registrationSnapshot of registrations.docs) {
      if (registrationSnapshot.data().status !== "registered") continue;
      await refundAndCancelRegistration(gateway, registrationSnapshot.ref, eventRef);
    }
    await eventRef.update({ refundPending: false });
    return { cancelled: true };
  } catch (error) {
    console.error("Could not complete event cancellation refunds.", error);
    await eventRef.update({ refundPending: true });
    throw new HttpsError("internal", "The event is cancelled, but some refunds could not be completed. Use Retry refunds to try again.");
  }
});

function formatEventWeekday(dateStr) {
  const parsed = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(parsed);
}

function parseRecommendationsResponse(rawText, validIds) {
  const parsed = JSON.parse(rawText || "{}");
  const summary = typeof parsed.summary === "string" ? parsed.summary.trim().slice(0, 260) : "";
  const seen = new Set();
  const recommendations = [];
  for (const item of Array.isArray(parsed.recommendations) ? parsed.recommendations : []) {
    const eventId = typeof item?.eventId === "string" ? item.eventId.trim() : "";
    const reason = typeof item?.reason === "string" ? item.reason.trim().slice(0, 180) : "";
    if (!eventId || !validIds.has(eventId) || seen.has(eventId) || !reason) continue;
    seen.add(eventId);
    recommendations.push({ eventId, reason });
    if (recommendations.length >= 4) break;
  }
  return {
    summary: summary || (recommendations.length
      ? "Here are the closest Gatherly events for what you described."
      : "No upcoming Gatherly events closely matched that request yet."),
    recommendations
  };
}

exports.recommendEvents = onCall(geminiCallableOptions, async request => {
  requireUser(request);
  const queryText = typeof request.data?.query === "string" ? request.data.query.trim() : "";
  if (queryText.length < 2 || queryText.length > 300) {
    throw new HttpsError("invalid-argument", "Describe what you're looking for in 2 to 300 characters.");
  }

  const apiKey = geminiApiKey.value()?.trim();
  if (!apiKey) {
    throw new HttpsError(
      "failed-precondition",
      "Gemini AI discovery is not configured yet. Set the GEMINI_API_KEY secret for Cloud Functions."
    );
  }

  const todayIso = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const snapshot = await db.collection("events").where("cancelled", "==", false).get();
  const availableEvents = snapshot.docs
    .map(docSnap => ({ id: docSnap.id, ...docSnap.data() }))
    .filter(event => {
      const attendees = Number(event.attendees || 0);
      const capacity = Number(event.capacity || 0);
      return (!event.date || event.date >= todayIso) && capacity > attendees;
    })
    .sort((left, right) => String(left.date || "").localeCompare(String(right.date || "")))
    .slice(0, 80);

  if (!availableEvents.length) {
    return {
      summary: "There are no open upcoming events available right now.",
      recommendations: []
    };
  }

  const catalog = availableEvents.map(event => ({
    id: event.id,
    title: event.title,
    category: event.category,
    date: event.date,
    weekday: formatEventWeekday(event.date),
    time: event.time || "",
    venue: event.venue,
    priceInInr: Number(event.price || 0),
    spotsLeft: Math.max(0, Number(event.capacity || 0) - Number(event.attendees || 0)),
    description: String(event.description || "").slice(0, 200),
    expectations: String(event.expectations || "").slice(0, 200)
  }));
  const validIds = new Set(catalog.map(item => item.id));

  const ai = new GoogleGenAI({ apiKey });
  try {
    const interaction = await ai.interactions.create({
      model: "gemini-4-hydrogen",
      store: false,
      system_instruction: [
        "You are Gatherly's warm, concise event concierge for events across Indian cities.",
        "Recommend up to 4 open upcoming events strictly from the provided JSON catalog that best fit the user's request.",
        "Respect constraints such as city, budget (priceInInr === 0 means free), category, day of week, time of day, and vibe.",
        "Today's date in India (IST) is " + todayIso + ".",
        "Only cite eventId values that exist verbatim in the catalog. If nothing genuinely matches, return an empty recommendations array and a helpful summary."
      ].join(" "),
      input: JSON.stringify({ request: queryText, events: catalog }),
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            summary: {
              type: "string",
              description: "One warm, concise sentence summarizing the picks or explaining why nothing matched."
            },
            recommendations: {
              type: "array",
              maxItems: 4,
              items: {
                type: "object",
                properties: {
                  eventId: {
                    type: "string",
                    description: "Exact id from the provided events catalog."
                  },
                  reason: {
                    type: "string",
                    description: "One short sentence explaining why this event fits the user's request."
                  }
                },
                required: ["eventId", "reason"]
              }
            }
          },
          required: ["summary", "recommendations"]
        }
      }
    });
    return parseRecommendationsResponse(interaction.output_text, validIds);
  } catch (error) {
    console.error("Gemini recommendEvents failed.", error);
    throw new HttpsError("internal", "Could not reach Gatherly AI right now. Please try again.");
  }
});
