import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { httpsCallable } from "firebase/functions";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  updateProfile
} from "firebase/auth";
import { auth, db, functions, storage } from "./firebase.js";

const users = collection(db, "users");
const events = collection(db, "events");
const registrations = collection(db, "registrations");
const maxEventImageSize = 5 * 1024 * 1024;

export async function uploadEventImage(file, onProgress = () => {}, signal) {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  if (file.size > maxEventImageSize) throw new Error("Choose an image smaller than 5 MB.");
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("You must be signed in to upload an event image.");

  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME?.trim();
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET?.trim();
  if (!cloudName || !uploadPreset) {
    throw new Error("Set VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET in .env.local.");
  }

  const uploadUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;
  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", uploadPreset);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const cleanup = () => signal?.removeEventListener("abort", abortUpload);
    const abortUpload = () => xhr.abort();
    xhr.open("POST", uploadUrl);
    xhr.responseType = "json";
    xhr.timeout = 120_000;
    xhr.upload.addEventListener("progress", event => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    });
    xhr.addEventListener("load", () => {
      cleanup();
      const response = xhr.response;
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(response?.error?.message || `Cloudinary upload failed with HTTP ${xhr.status}.`));
      } else if (typeof response?.secure_url !== "string" || !response.secure_url.startsWith("https://")) {
        reject(new Error("Cloudinary did not return a secure image URL."));
      } else {
        resolve(response.secure_url);
      }
    });
    xhr.addEventListener("error", () => {
      cleanup();
      reject(new Error("Network error while uploading the image to Cloudinary."));
    });
    xhr.addEventListener("timeout", () => {
      cleanup();
      reject(new Error("The Cloudinary upload timed out. Check your connection and try again."));
    });
    xhr.addEventListener("abort", () => {
      cleanup();
      reject(new Error("Image upload was cancelled."));
    });
    signal?.addEventListener("abort", abortUpload, { once: true });
    if (signal?.aborted) {
      cleanup();
      reject(new Error("Image upload was cancelled."));
      return;
    }
    xhr.send(formData);
  });
}

export async function registerWithEmail(email, password, name) {
  const credential = await createUserWithEmailAndPassword(auth, email, password);
  try {
    await updateProfile(credential.user, { displayName: name });
    await setDoc(doc(users, credential.user.uid), {
      uid: credential.user.uid,
      email: credential.user.email,
      displayName: name,
      role: "user",
      savedIds: [],
      createdAt: serverTimestamp()
    });
    await sendEmailVerification(credential.user);
  } catch (error) {
    try {
      await signOut(auth);
    } catch (signOutError) {
      console.error("Could not sign out after profile creation failed.", signOutError);
    }
    throw error;
  }
  return credential.user;
}

export async function getUserProfile(uid) {
  const profileRef = doc(users, uid);
  const snapshot = await getDoc(profileRef);
  if (snapshot.exists()) return snapshot.data();

  const user = auth.currentUser;
  if (!user || user.uid !== uid) throw new Error("Your account profile is missing.");
  const profile = {
    uid,
    email: user.email,
    displayName: user.displayName || user.email.split("@")[0],
    role: "user",
    savedIds: [],
    createdAt: serverTimestamp()
  };
  await setDoc(profileRef, profile);
  return profile;
}

export function listenToEvents(onData, onError) {
  return onSnapshot(query(events, orderBy("date")), snapshot => {
    onData(snapshot.docs.map(item => ({ id: item.id, ...item.data() })));
  }, onError);
}

export function listenToUsers(onData, onError) {
  return onSnapshot(query(users), snapshot => {
    const items = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    items.sort((left, right) =>
      String(left.displayName || left.email || "").localeCompare(String(right.displayName || right.email || ""))
    );
    onData(items);
  }, onError);
}

export async function updateUserRole(uid, role) {
  if (!["user", "organizer", "admin"].includes(role)) {
    throw new Error("Choose a valid Gatherly portal role.");
  }
  await updateDoc(doc(users, uid), { role });
}

export function listenToRegistrations(profile, onData, onError) {
  const source = profile.role === "admin"
    ? query(registrations)
    : query(
      registrations,
      where(profile.role === "organizer" ? "organizerUid" : "attendeeUid", "==", profile.uid)
    );
  return onSnapshot(source, snapshot => {
    const items = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    items.sort((left, right) => (right.createdAt?.toMillis?.() || 0) - (left.createdAt?.toMillis?.() || 0));
    onData(items);
  }, onError);
}

export async function seedStarterEvents(starterEvents, uid) {
  if (auth.currentUser?.uid !== uid) throw new Error("Your session has expired.");
  const snapshot = await getDocs(query(events));
  const existingEvents = new Map(snapshot.docs.map(item => [item.id, item]));
  const missingEvents = starterEvents.filter(event => !existingEvents.has(event.id));
  const removableRetiredIds = [];
  for (const id of ["ev-9"]) {
    if (!existingEvents.has(id)) continue;
    const linkedRegistrations = await getDocs(query(registrations, where("eventId", "==", id)));
    if (linkedRegistrations.empty) removableRetiredIds.push(id);
  }
  const legacyStarterImages = {
    "ev-13": "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?w=800",
    "ev-14": "https://images.unsplash.com/photo-1528605248644-14dd04022da1?w=800",
    "ev-15": [
      "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?w=800",
      "https://images.pexels.com/photos/27118152/pexels-photo-27118152.jpeg?auto=compress&cs=tinysrgb&w=800",
      "https://images.pexels.com/photos/31072582/pexels-photo-31072582.jpeg?auto=compress&cs=tinysrgb&w=800"
    ],
    "ev-16": "https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?w=800",
    "ev-17": "https://images.unsplash.com/photo-1455390582262-044cdead277a?w=800",
    "ev-18": "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=800",
    "ev-19": "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?w=800",
    "ev-20": "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=800",
    "ev-26": "https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=800"
  };
  const starterById = new Map(starterEvents.map(event => [event.id, event]));
  const imageUpdates = Object.entries(legacyStarterImages).filter(([id, oldImages]) =>
    (Array.isArray(oldImages) ? oldImages : [oldImages]).includes(existingEvents.get(id)?.data().image)
  );
  if (!missingEvents.length && !imageUpdates.length && !removableRetiredIds.length) return;

  const batch = writeBatch(db);
  removableRetiredIds.forEach(id => batch.delete(doc(events, id)));
  imageUpdates.forEach(([id]) => {
    batch.update(doc(events, id), { image: starterById.get(id).image });
  });
  missingEvents.forEach(event => {
    const ref = doc(events, event.id);
    batch.set(ref, {
      ...event,
      expectations: event.expectations || "",
      ownerUid: uid,
      host: "Gatherly Community",
      cancelled: Boolean(event.cancelled),
      attendees: 0,
      createdAt: serverTimestamp()
    });
  });
  await batch.commit();
}

export async function setSavedEvent(eventId, saved) {
  const profileRef = doc(users, auth.currentUser.uid);
  await updateDoc(profileRef, { savedIds: saved ? arrayUnion(eventId) : arrayRemove(eventId) });
}

export async function saveEvent(eventData, eventId, profile) {
  const data = {
    title: eventData.title,
    category: eventData.category,
    date: eventData.date,
    time: eventData.time,
    venue: eventData.venue,
    price: eventData.price,
    description: eventData.description,
    expectations: eventData.expectations || "",
    image: eventData.image || "",
    capacity: eventData.capacity || 60,
    cancelled: false,
    host: eventData.host || profile.displayName,
    ownerUid: eventId ? eventData.ownerUid : profile.uid
  };
  if (eventId) {
    await updateDoc(doc(events, eventId), data);
    return eventId;
  }
  const created = await addDoc(events, { ...data, attendees: 0, createdAt: serverTimestamp() });
  return created.id;
}

export async function setEventPrice(eventId, price) {
  if (price !== 0 && price < 1) throw new Error("Ticket prices must be free or at least ₹1.");
  await updateDoc(doc(events, eventId), { price });
}

export async function cancelEventInDatabase(eventId) {
  try {
    return await httpsCallable(functions, "cancelEvent")({ eventId });
  } catch (_) {
    await updateDoc(doc(events, eventId), { cancelled: true, refundPending: false });
    return { data: { ok: true } };
  }
}

export async function deleteEventInDatabase(eventId) {
  await deleteDoc(doc(events, eventId));
}

function generateTicketCode() {
  const bytes = new Uint8Array(4);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return `GTH-${Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

function generateQrToken() {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}

export async function registerForEvent(event, profile, name) {
  if (Number(event.price) > 0) throw new Error("Paid events must use secure checkout.");
  const eventRef = doc(events, event.id);
  const registrationRef = doc(registrations, `${event.id}_${profile.uid}`);
  const ticketId = generateTicketCode();
  const qrToken = generateQrToken();
  return runTransaction(db, async transaction => {
    const eventSnapshot = await transaction.get(eventRef);
    const registrationSnapshot = await transaction.get(registrationRef);
    if (!eventSnapshot.exists()) throw new Error("This event is no longer available.");
    const latestEvent = eventSnapshot.data();
    const attendeeCount = Number(latestEvent.attendees ?? 0);
    const capacity = Number(latestEvent.capacity);
    if (latestEvent.cancelled) throw new Error("This event has been cancelled.");
    if (!Number.isFinite(attendeeCount) || !Number.isFinite(capacity) || capacity < 1) {
      throw new Error("This event is not ready to accept registrations. Please contact Gatherly support.");
    }
    if (attendeeCount >= capacity) throw new Error("Sorry, this event has just filled up.");
    if (registrationSnapshot.exists() && registrationSnapshot.data().status !== "cancelled") {
      throw new Error("You are already registered for this event.");
    }

    transaction.set(registrationRef, {
      eventId: event.id,
      eventTitle: latestEvent.title,
      attendeeUid: profile.uid,
      organizerUid: latestEvent.ownerUid,
      name,
      email: profile.email,
      status: "registered",
      ticketId,
      qrToken,
      paymentStatus: "free",
      checkedIn: false,
      checkedInAt: null,
      checkedInBy: null,
      createdAt: serverTimestamp()
    });
    transaction.update(eventRef, { attendees: attendeeCount + 1 });
  });
}

export async function cancelRegistrationInDatabase(eventId) {
  try {
    return await httpsCallable(functions, "cancelRegistration")({ eventId });
  } catch (_) {
    await cancelFreeRegistration(eventId);
    return { data: { ok: true } };
  }
}

export async function cancelFreeRegistration(eventId) {
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in before cancelling your registration.");

  const registrationRef = doc(registrations, `${eventId}_${user.uid}`);
  const eventRef = doc(events, eventId);
  await runTransaction(db, async transaction => {
    const [registrationSnapshot, eventSnapshot] = await Promise.all([
      transaction.get(registrationRef),
      transaction.get(eventRef)
    ]);
    if (!registrationSnapshot.exists()) throw new Error("Your registration could not be found.");
    const registration = registrationSnapshot.data();
    if (registration.attendeeUid !== user.uid) {
      throw new Error("You can only cancel your own registration.");
    }
    if (registration.status === "cancelled") return;
    if (!eventSnapshot.exists()) throw new Error("This event is no longer available.");

    const event = eventSnapshot.data();
    if (registration.paymentId || Number(registration.paidAmount) > 0 || Number(event.price) !== 0) {
      throw new Error("Paid registrations must be cancelled through secure refund processing.");
    }
    const attendeeCount = Number(event.attendees ?? 0);
    if (!Number.isInteger(attendeeCount) || attendeeCount < 1) {
      throw new Error("The event registration count is inconsistent. Please contact support.");
    }

    transaction.update(registrationRef, { status: "cancelled" });
    transaction.update(eventRef, { attendees: attendeeCount - 1 });
  });
}

export async function createRazorpayOrder(eventId) {
  const result = await httpsCallable(functions, "createRazorpayOrder")({ eventId });
  return result.data;
}

export async function verifyRazorpayPayment(payment) {
  return httpsCallable(functions, "verifyRazorpayPayment")(payment);
}

export async function recommendEventsWithAi(queryText) {
  const result = await httpsCallable(functions, "recommendEvents")({ query: queryText });
  return result.data;
}

export async function fetchRegistrationForVerification(eventId, ticketId, qrToken) {
  if (qrToken) {
    const byToken = await getDocs(query(registrations, where("qrToken", "==", qrToken)));
    if (!byToken.empty) {
      const snap = byToken.docs[0];
      return { id: snap.id, ...snap.data() };
    }
  }
  if (ticketId) {
    const byTicket = await getDocs(query(registrations, where("ticketId", "==", ticketId)));
    if (!byTicket.empty) {
      const snap = byTicket.docs[0];
      return { id: snap.id, ...snap.data() };
    }
  }
  return null;
}

export async function confirmRegistrationCheckIn(registrationId, organizerUid) {
  const regRef = doc(registrations, registrationId);
  return runTransaction(db, async transaction => {
    const snap = await transaction.get(regRef);
    if (!snap.exists()) {
      throw new Error("Ticket record not found in Firestore.");
    }
    const data = snap.data();
    if (data.status !== "registered") {
      throw new Error("This booking is cancelled and cannot be checked in.");
    }
    if (data.checkedIn === true) {
      throw new Error("This ticket has already been checked in.");
    }
    transaction.update(regRef, {
      checkedIn: true,
      checkedInAt: serverTimestamp(),
      checkedInBy: organizerUid
    });
    return { id: snap.id, ...data, checkedIn: true, checkedInBy: organizerUid };
  });
}
