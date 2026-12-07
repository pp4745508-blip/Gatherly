const KNOWN_CITIES = [
  "mumbai",
  "bengaluru",
  "bangalore",
  "delhi",
  "hyderabad",
  "chennai",
  "pune",
  "jaipur",
  "kochi",
  "ahmedabad",
  "varanasi",
  "panaji",
  "goa",
  "lucknow",
  "kolkata"
];

const CATEGORY_KEYWORDS = {
  Music: ["music", "concert", "band", "bands", "indie", "jazz", "open mic", "singer", "live", "gig", "acoustic", "nightlife"],
  "Food & Drink": ["food", "drink", "brunch", "dinner", "supper", "pasta", "cooking", "chai", "coffee", "chaat", "street food", "culinary", "meal", "eat"],
  "Arts & Culture": ["art", "arts", "culture", "print", "printing", "sketch", "sketchbook", "drawing", "film", "cinema", "heritage", "gallery", "creative", "craft", "workshop", "museum"],
  Outdoors: ["outdoor", "outdoors", "picnic", "park", "hike", "hiking", "trail", "cycle", "cycling", "beach", "cleanup", "nature", "sunrise", "river", "walk"],
  Wellness: ["wellness", "yoga", "breathwork", "sound bath", "calm", "meditation", "mindful", "dance", "move", "relax", "relaxed", "morning"],
  Community: ["community", "meetup", "social", "board game", "games", "plant", "swap", "repair", "pottery", "clay", "makers", "neighbours", "neighbors", "friends", "networking"]
};

const STOP_WORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "am", "do", "does", "did",
  "i", "me", "my", "we", "our", "you", "your", "it", "its", "this", "that", "these", "those",
  "in", "on", "at", "to", "for", "of", "with", "by", "from", "about", "as", "into", "or", "and",
  "can", "could", "would", "should", "will", "how", "what", "when", "where", "who", "which", "why",
  "any", "all", "some", "find", "show", "give", "tell", "get", "looking", "want", "need", "please",
  "event", "events", "gatherly", "plan", "plans", "under", "below", "less", "than", "rs", "inr",
  "list", "available", "happening", "upcoming", "open", "suggest", "recommend"
]);

function normalizeText(value) {
  return String(value || "").toLowerCase().trim();
}

function tokenize(value) {
  return normalizeText(value)
    .replace(/₹/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(token => token.length > 1 && !STOP_WORDS.has(token));
}

function formatInr(amount) {
  const num = Number(amount || 0);
  return num === 0 ? "Free" : `₹${num}`;
}

function getSpotsLeft(event) {
  return Math.max(0, Number(event?.capacity || 0) - Number(event?.attendees || 0));
}

function getTimePeriod(timeStr) {
  const [hourStr] = String(timeStr || "12:00").split(":");
  const hour = Number(hourStr);
  if (Number.isNaN(hour)) return "";
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  if (hour < 20) return "evening";
  return "night";
}

function getWeekdayName(dateStr) {
  if (!dateStr) return "";
  const parsed = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString("en-US", { weekday: "long" }).toLowerCase();
}

function parseQueryConstraints(rawQuery) {
  const text = normalizeText(rawQuery);
  const tokens = tokenize(rawQuery);

  let maxPrice = null;
  let freeOnly = false;
  if (/\bfree\b|\bno cost\b|\bzero\b|\b₹\s*0\b/.test(text)) {
    freeOnly = true;
    maxPrice = 0;
  } else {
    const budgetMatch = text.match(/(?:under|below|less than|max|budget|within|upto|up to)\s*(?:₹|rs\.?|inr)?\s*(\d+)/);
    if (budgetMatch) {
      maxPrice = Number(budgetMatch[1]);
    }
  }

  const cities = KNOWN_CITIES.filter(city => text.includes(city)).map(city => (city === "bangalore" ? "bengaluru" : city));
  if (text.includes("goa") && !cities.includes("panaji")) cities.push("panaji");

  const matchedCategories = Object.entries(CATEGORY_KEYWORDS)
    .filter(([category, words]) => {
      if (text.includes(category.toLowerCase())) return true;
      return words.some(word => text.includes(word));
    })
    .map(([category]) => category);

  const timePeriods = [];
  if (/\bmorning\b|\bsunrise\b|\bbreakfast\b|\bbrunch\b/.test(text)) timePeriods.push("morning");
  if (/\bafternoon\b|\blunch\b/.test(text)) timePeriods.push("afternoon");
  if (/\bevening\b|\bsunset\b/.test(text)) timePeriods.push("evening");
  if (/\bnight\b|\blate\b/.test(text)) timePeriods.push("night");

  const weekendOnly = /\bweekend\b|\bsaturday\b|\bsunday\b/.test(text);
  const specificDays = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
    .filter(day => text.includes(day));

  return {
    text,
    tokens,
    maxPrice,
    freeOnly,
    cities: Array.from(new Set(cities)),
    matchedCategories,
    timePeriods,
    weekendOnly,
    specificDays
  };
}

export function findMatchingEventsLocally(rawQuery, events = [], todayIso = "") {
  const constraints = parseQueryConstraints(rawQuery);
  const today = todayIso || new Date().toISOString().slice(0, 10);

  const openEvents = (events || []).filter(event => {
    if (!event || event.cancelled) return false;
    if (event.date && event.date < today) return false;
    return getSpotsLeft(event) > 0;
  });

  if (!openEvents.length) {
    return {
      summary: "There are no open upcoming events available right now.",
      recommendations: []
    };
  }

  const scored = openEvents.map(event => {
    const title = normalizeText(event.title);
    const venue = normalizeText(event.venue);
    const desc = normalizeText(event.description);
    const exp = normalizeText(event.expectations);
    const category = normalizeText(event.category);
    const host = normalizeText(event.host);
    const price = Number(event.price || 0);
    const period = getTimePeriod(event.time);
    const weekday = getWeekdayName(event.date);

    // Hard filters when explicitly specified
    if (constraints.freeOnly && price > 0) return { event, score: -1, reasons: [] };
    if (constraints.maxPrice !== null && price > constraints.maxPrice) return { event, score: -1, reasons: [] };
    if (constraints.cities.length && !constraints.cities.some(city => venue.includes(city))) {
      return { event, score: -1, reasons: [] };
    }
    if (constraints.specificDays.length && !constraints.specificDays.includes(weekday)) {
      return { event, score: -1, reasons: [] };
    }
    if (constraints.weekendOnly && weekday && weekday !== "saturday" && weekday !== "sunday") {
      return { event, score: -1, reasons: [] };
    }

    let score = 0;
    const reasons = [];

    if (constraints.cities.length) {
      score += 8;
      reasons.push(`Located at ${event.venue}`);
    }
    if (constraints.freeOnly && price === 0) {
      score += 8;
      reasons.push("Free entry");
    } else if (constraints.maxPrice !== null && price <= constraints.maxPrice) {
      score += 5;
      reasons.push(`${formatInr(price)} fits your budget`);
    }
    if (constraints.matchedCategories.includes(event.category)) {
      score += 7;
      reasons.push(`Matches ${event.category}`);
    }
    if (constraints.timePeriods.length && constraints.timePeriods.includes(period)) {
      score += 4;
      reasons.push(`${period.charAt(0).toUpperCase() + period.slice(1)} timing (${event.time})`);
    }
    if (constraints.specificDays.length || constraints.weekendOnly) {
      score += 4;
    }

    let tokenHits = 0;
    for (const token of constraints.tokens) {
      if (title.includes(token)) {
        score += 5;
        tokenHits += 1;
      } else if (category.includes(token) || venue.includes(token)) {
        score += 4;
        tokenHits += 1;
      } else if (desc.includes(token) || exp.includes(token) || host.includes(token)) {
        score += 2;
        tokenHits += 1;
      }
    }

    // If user didn't give strict constraints, give a slight boost to sooner events
    if (score === 0 && constraints.tokens.length === 0) {
      score = 1;
    }

    if (score <= 0) return { event, score: -1, reasons: [] };

    const reasonText = reasons.length
      ? `${reasons.slice(0, 2).join(" · ")}.`
      : tokenHits > 0
        ? `Matches your search in ${event.category} at ${event.venue}.`
        : `${event.category} event at ${event.venue} (${formatInr(price)}).`;

    return { event, score, reasons: [reasonText] };
  })
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || String(a.event.date || "").localeCompare(String(b.event.date || "")))
    .slice(0, 4);

  if (!scored.length) {
    return {
      summary: "No upcoming open events matched all of those filters. Try broadening the city, budget, or category.",
      recommendations: []
    };
  }

  return {
    summary: `Found ${scored.length} matching Gatherly ${scored.length === 1 ? "event" : "events"} for "${String(rawQuery).trim()}".`,
    recommendations: scored.map(item => ({
      eventId: item.event.id,
      reason: item.reasons[0]
    }))
  };
}

function buildEventSummaryLine(event) {
  const spots = getSpotsLeft(event);
  return `• **${event.title}** (${event.category}) — ${event.date} at ${event.time || "TBA"}, ${event.venue} · ${formatInr(event.price)} · ${spots} spots left`;
}

export function answerEventManagementQuestion(rawQuery, context = {}) {
  const query = String(rawQuery || "").trim();
  const text = normalizeText(query);
  const {
    events = [],
    registrations = [],
    savedIds = [],
    profile = null,
    activePortal = "user",
    users = []
  } = context;

  const activeEvents = events.filter(ev => ev && !ev.cancelled);
  const activeRegistrations = registrations.filter(reg => reg && reg.status !== "cancelled");

  if (!query) {
    return {
      text: "Ask me anything about Gatherly — finding events, your bookings & tickets, cancellations, Razorpay checkout, organizing events, or admin controls.",
      actions: [{ label: "Discover events", type: "view", value: "discover" }]
    };
  }

  // 1. Greetings & general help
  if (/^(hi|hello|hey|namaste|good morning|good evening|good afternoon|yo|sup)\b/.test(text) && text.split(/\s+/).length <= 4) {
    const name = profile?.displayName ? `, ${profile.displayName.split(" ")[0]}` : "";
    return {
      text: `Hi${name}! Ask me anything about Gatherly events or event management — event details, bookings, tickets, cancellations, hosting, or recommendations.`
    };
  }

  // 2. User's saved events / shortlist (check before general "my events" / registrations)
  if (/\b(my|show|view)\b.*\b(saved|shortlist|bookmark|bookmarked|wishlist|favorites|favourites)\b/.test(text)) {
    const savedEvents = activeEvents.filter(ev => savedIds.includes(ev.id));
    if (!savedEvents.length) {
      return {
        text: "You haven't saved any events yet. Click the **heart (♡)** icon on any event card in Discover to add it to your shortlist.",
        actions: [{ label: "Go to Discover", type: "view", value: "discover" }]
      };
    }
    return {
      text: `You have **${savedEvents.length}** saved ${savedEvents.length === 1 ? "event" : "events"}:\n${savedEvents.slice(0, 5).map(buildEventSummaryLine).join("\n")}`,
      actions: [{ label: "Open Saved Events", type: "view", value: "saved-events" }],
      eventIds: savedEvents.slice(0, 3).map(e => e.id)
    };
  }

  // 3. User's own registrations / bookings / tickets / schedule
  if (/\b(my|mine)\b.*\b(booking|bookings|registration|registrations|event|events|ticket|tickets|plan|plans|schedule)\b|\bwhat am i registered\b|\bmy passes\b/.test(text)) {
    if (!activeRegistrations.length) {
      return {
        text: "You don't have any active event registrations right now. Head to **Discover** to browse upcoming events and save your spot!",
        actions: [{ label: "Browse Discover", type: "view", value: "discover" }]
      };
    }
    const lines = activeRegistrations.slice(0, 5).map(reg => {
      const ev = events.find(e => e.id === reg.eventId);
      if (!ev) return `• ${reg.eventTitle || "Event"} (${reg.date || "Upcoming"})`;
      return `• **${ev.title}** — ${ev.date} at ${ev.time || "TBA"}, ${ev.venue} (${formatInr(ev.price)})`;
    });
    const extra = activeRegistrations.length > 5 ? `\n...and ${activeRegistrations.length - 5} more.` : "";
    return {
      text: `You have **${activeRegistrations.length}** active ${activeRegistrations.length === 1 ? "registration" : "registrations"}:\n${lines.join("\n")}${extra}\n\nOpen **Events** in the sidebar to view your monthly calendar, set reminders, open your Event Pass ticket, or cancel a booking.`,
      actions: [{ label: "Open My Events", type: "view", value: "my-events" }],
      eventIds: activeRegistrations.slice(0, 3).map(r => r.eventId).filter(Boolean)
    };
  }

  // 4. User's role / account / portal switching
  if (/\b(my role|what role|which portal|switch portal|change portal|account info|who am i)\b/.test(text)) {
    const role = profile?.role || "user";
    const name = profile?.displayName || "Gatherly User";
    const email = profile?.email || "";
    return {
      text: `You're signed in as **${name}**${email ? ` (${email})` : ""}.\n• **Account role:** \`${role}\`\n• **Active portal:** \`${activePortal}\`\n\nTo switch portals, click your **profile avatar button** in the top-right corner. Everyone has access to the **Attendee** portal; **Event Organizer** and **Admin** portals appear when your account is assigned that role by an administrator.`
    };
  }

  // 5. Creating & managing events (Organizer / Admin)
  if (/\b(create|add|host|publish|edit|update|poster|cover image|cloudinary)\b.*\b(event|events|listing)\b|\borganizer\b|\bhow do i host\b/.test(text)) {
    return {
      text: `**Creating & Managing Events on Gatherly:**\n1. **Access:** Public signup creates an Attendee account. An Admin must assign you the \`organizer\` or \`admin\` role in **Admin → People & access** (you can also sign in directly via the Organizer login page).\n2. **Create an event:** Open the **Event Organizer** or **Admin** portal and click **＋ Create event** (or **＋ Add event**).\n3. **Details required:** Event name (max 70 chars), Category (or custom category), Ticket price (**₹0 to ₹499**), Date & Time, Venue, Short description, optional "What to expect", and a **cover image** (up to 5 MB, uploaded via Cloudinary).\n4. **Manage:** Edit details, update ticket prices, view the **Event Analytics** chart, or cancel/delete an event.`,
      actions: profile?.role === "organizer" || profile?.role === "admin"
        ? [{ label: "Open Organizer Portal", type: "view", value: "organizer" }]
        : []
    };
  }

  // 6. Admin portal & role assignment
  if (/\b(admin|control room|people & access|assign role|bootstrap|all registrations|commission)\b/.test(text)) {
    const adminInfo = profile?.role === "admin" && users.length
      ? `\n\nCurrently there are **${users.length}** accounts, **${activeEvents.length}** active events, and **${activeRegistrations.length}** registrations visible.`
      : "";
    return {
      text: `**Admin Control Room Features:**\n• **Commission & Analytics (Admin only):** Configure the platform commission rate (%), view gross ticket volume, platform commission earned, net organizer payout, the rise/decrease trend chart, and the **Category Share** pie chart.\n• **All registrations:** View live free and paid bookings across Gatherly, search by attendee or event, and filter by \`All\`, \`Active\`, or \`Cancelled\`.\n• **Event listings:** Add new events, edit any event, update ticket prices, or cancel/delete events.\n• **People & access:** Assign \`user\`, \`organizer\`, or \`admin\` roles to accounts (your own role is protected).${adminInfo}`,
      actions: profile?.role === "admin"
        ? [{ label: "Open Admin Portal", type: "view", value: "admin" }]
        : []
    };
  }

  // 7. Cancellations & Refunds
  if (/\b(cancel|cancellation|refund|refunds|money back)\b/.test(text)) {
    return {
      text: `**Cancellations & Refunds:**\n• **Cancel a booking:** Go to **Events** in the sidebar, find your registered event, and click **Cancel registration**.\n• **Free events:** Cancelled immediately and your spot is released.\n• **Paid events:** Requests a full refund through Razorpay and marks the registration as cancelled.\n• **If a host cancels an event:** The event is immediately removed from active listings, and registered attendees receive a cancellation update in **Notifications**.`,
      actions: [{ label: "Go to My Events", type: "view", value: "my-events" }]
    };
  }

  // 8. Payments / Razorpay / Pricing
  if (/\b(pay|payment|payments|razorpay|upi|card|checkout|price|pricing|fee|cost)\b/.test(text) && !/\bfree events\b|\bunder\b/.test(text)) {
    return {
      text: `**Payments & Ticket Pricing on Gatherly:**\n• All event tickets are priced in **INR (₹0 – ₹499)**.\n• **Free events (₹0):** Instant registration saved directly to your account.\n• **Paid events (₹1 – ₹499):** Uses **Razorpay Checkout** (supports cards & UPI) with server-verified orders before saving your registration.`
    };
  }

  // 9. Registration / Booking / Tickets / Check-in
  if (/\b(register|registration|book|booking|reserve|spot|ticket|tickets|pass|check-in|check in|full)\b/.test(text)) {
    return {
      text: `**How to Register & View Your Ticket:**\n1. Open **Discover** and click any event card (or **Details**) to view the date, time, venue, price, and spots left.\n2. Click **Register** (or **Book ticket**) to confirm your spot. If an event is full or cancelled, registration is disabled.\n3. After booking, open **Events** in the sidebar and click **View ticket** to open your **Gatherly Event Pass** (you can also copy/share pass details).\n4. At the venue, simply show your name to the organizer for check-in.`,
      actions: [
        { label: "Discover events", type: "view", value: "discover" },
        { label: "My Events & Tickets", type: "view", value: "my-events" }
      ]
    };
  }

  // 10. Notifications & Reminders
  if (/\b(notification|notifications|bell|reminder|reminders|remind me|alert|alerts)\b/.test(text)) {
    return {
      text: `**Notifications & Reminders:**\n• On any registered event in **Events**, click **🔔 Remind me** to schedule a reminder (**Immediate**, **15 min**, **1 hour**, or **24 hours** before the event).\n• Click the **Notifications bell** in the left sidebar to see reminders, registration confirmations, and event cancellation updates.\n• Read status is saved per account, and you can click **Mark all read** anytime.`
    };
  }

  // 11. Calendar / Dashboard / Help / Platform overview
  if (/\b(calendar|dashboard|agenda|overview|how does gatherly work|entire event management|features)\b/.test(text)) {
    return {
      text: `**Gatherly Platform Overview:**\n• **Discover:** Browse events across Indian cities, filter by 6 categories, search (\`⌘ K\`), sort by Soonest/Latest, or use **Ask Gatherly AI**.\n• **Dashboard:** See your booking stats, upcoming registered events, unbooked suggestions, and saved shortlist.\n• **Events:** View your monthly **Booking Calendar** (click any date for that day's agenda), open **Event Pass** tickets, or cancel bookings.\n• **Saved events:** Your bookmarked shortlist.\n• **Organizer & Admin Portals:** Create/edit events, upload covers, track attendees & ticket value, and manage user roles.`,
      actions: [
        { label: "Dashboard", type: "view", value: "dashboard" },
        { label: "Help & FAQs", type: "view", value: "help" }
      ]
    };
  }

  // 12. Specific event lookup by title (handles when, where, price, host, spots, expectations, status, or general info)
  const matchedByTitle = activeEvents.find(ev => {
    const title = normalizeText(ev.title);
    const titleTokens = tokenize(ev.title).filter(t => t.length > 3);
    return title.length > 3 && (text.includes(title) || (titleTokens.length >= 2 && titleTokens.every(t => text.includes(t))));
  });
  if (matchedByTitle) {
    const reg = activeRegistrations.find(r => r.eventId === matchedByTitle.id);
    const spots = getSpotsLeft(matchedByTitle);

    if (/\b(where|venue|location|address|city|place)\b/.test(text)) {
      return {
        text: `**${matchedByTitle.title}** is taking place at **${matchedByTitle.venue}**.`,
        eventIds: [matchedByTitle.id]
      };
    }
    if (/\b(when|date|time|day|schedule|start)\b/.test(text)) {
      return {
        text: `**${matchedByTitle.title}** is scheduled for **${matchedByTitle.date}** at **${matchedByTitle.time || "TBA"}** (${matchedByTitle.venue}).`,
        eventIds: [matchedByTitle.id]
      };
    }
    if (/\b(who|host|organizer|organiser|hosted)\b/.test(text)) {
      return {
        text: `**${matchedByTitle.title}** is hosted by **${matchedByTitle.host || "Gatherly Host"}**.`,
        eventIds: [matchedByTitle.id]
      };
    }
    if (/\b(price|cost|fee|ticket|how much|free|inr|rs)\b/.test(text)) {
      return {
        text: `Tickets for **${matchedByTitle.title}** are **${formatInr(matchedByTitle.price)}** (${spots} of ${matchedByTitle.capacity} spots left).`,
        eventIds: [matchedByTitle.id]
      };
    }
    if (/\b(spot|spots|seat|seats|capacity|available|full|left|attendees)\b/.test(text)) {
      return {
        text: `**${matchedByTitle.title}** currently has **${spots}** of **${matchedByTitle.capacity}** spots left (${Number(matchedByTitle.attendees || 0)} registered).`,
        eventIds: [matchedByTitle.id]
      };
    }
    if (/\b(expect|expectations|include|includes|bring|details|about)\b/.test(text) && matchedByTitle.expectations) {
      return {
        text: `**What to expect at ${matchedByTitle.title}:**\n${matchedByTitle.expectations}`,
        eventIds: [matchedByTitle.id]
      };
    }
    if (/\b(am i registered|my registration|did i book|booked)\b/.test(text)) {
      return {
        text: reg
          ? `Yes, you are registered for **${matchedByTitle.title}** on **${matchedByTitle.date}** at **${matchedByTitle.venue}**.`
          : `No, you are not registered for **${matchedByTitle.title}** yet. There are **${spots}** spots left (${formatInr(matchedByTitle.price)}).`,
        eventIds: [matchedByTitle.id]
      };
    }

    return {
      text: `**${matchedByTitle.title}** (${matchedByTitle.category})\n• **When:** ${matchedByTitle.date} at ${matchedByTitle.time || "TBA"}\n• **Where:** ${matchedByTitle.venue}\n• **Host:** ${matchedByTitle.host || "Gatherly Host"}\n• **Price:** ${formatInr(matchedByTitle.price)}\n• **Availability:** ${spots} of ${matchedByTitle.capacity} spots left\n• **Status:** ${reg ? "You are registered" : spots > 0 ? "Open for registration" : "Currently full"}\n\n${matchedByTitle.description || ""}`,
      eventIds: [matchedByTitle.id]
    };
  }

  // 13. Platform-wide event stats, cheapest, soonest, latest, most popular, list all
  if (/\b(cheapest|lowest price|least expensive)\b/.test(text)) {
    const cheapest = [...activeEvents].sort((a, b) => Number(a.price || 0) - Number(b.price || 0)).slice(0, 4);
    if (!cheapest.length) return { text: "There are no active events right now." };
    return {
      text: `Here are the lowest-priced upcoming events:\n${cheapest.map(buildEventSummaryLine).join("\n")}`,
      eventIds: cheapest.map(e => e.id)
    };
  }
  if (/\b(most expensive|highest price|priciest)\b/.test(text)) {
    const priciest = [...activeEvents].sort((a, b) => Number(b.price || 0) - Number(a.price || 0)).slice(0, 4);
    if (!priciest.length) return { text: "There are no active events right now." };
    return {
      text: `Here are the highest-priced upcoming events:\n${priciest.map(buildEventSummaryLine).join("\n")}`,
      eventIds: priciest.map(e => e.id)
    };
  }
  if (/\b(most popular|trending|busiest|top event|highest attendance)\b/.test(text)) {
    const popular = [...activeEvents].sort((a, b) => Number(b.attendees || 0) - Number(a.attendees || 0)).slice(0, 4);
    if (!popular.length) return { text: "There are no active events right now." };
    return {
      text: `Here are the most popular upcoming events:\n${popular.map(buildEventSummaryLine).join("\n")}`,
      eventIds: popular.map(e => e.id)
    };
  }
  if (/\b(latest event|furthest|last event)\b/.test(text)) {
    const latest = [...activeEvents].sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))).slice(0, 3);
    if (!latest.length) return { text: "There are no active events right now." };
    return {
      text: `Here are the latest scheduled events:\n${latest.map(buildEventSummaryLine).join("\n")}`,
      eventIds: latest.map(e => e.id)
    };
  }
  if (/\b(how many events|total events|categories|cities|upcoming|soonest|next event)\b/.test(text)) {
    const cats = Array.from(new Set(activeEvents.map(e => e.category).filter(Boolean)));
    const freeCount = activeEvents.filter(e => Number(e.price || 0) === 0).length;
    const openCount = activeEvents.filter(e => getSpotsLeft(e) > 0).length;
    const soonest = [...activeEvents].sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")))[0];
    return {
      text: `There are currently **${activeEvents.length}** active events on Gatherly (**${openCount}** open for booking, **${freeCount}** free).\n• **Categories:** ${cats.join(", ")}\n${soonest ? `• **Next upcoming:** ${soonest.title} on ${soonest.date} in ${soonest.venue} (${formatInr(soonest.price)})` : ""}`,
      actions: [{ label: "Browse Discover", type: "view", value: "discover" }],
      eventIds: soonest ? [soonest.id] : []
    };
  }

  // 14. Try matching events from the catalog for any event-discovery style question
  const localMatch = findMatchingEventsLocally(query, activeEvents);
  if (localMatch.recommendations.length > 0) {
    const matchedEvents = localMatch.recommendations
      .map(rec => activeEvents.find(e => e.id === rec.eventId))
      .filter(Boolean);
    return {
      text: `${localMatch.summary}\n\n${matchedEvents.map(buildEventSummaryLine).join("\n")}`,
      eventIds: matchedEvents.map(e => e.id)
    };
  }

  // If the user asked an event-related question (e.g., an unsupported city or budget) that had 0 matches, give a helpful event answer
  if (/\b(event|events|show|find|list|recommend|suggest|city|cities|ticket|tickets|free|under|music|food|art|outdoor|wellness|community)\b/.test(text)) {
    return {
      text: `I couldn't find any upcoming open events matching "${query}". Gatherly currently hosts events across Mumbai, Bengaluru, Delhi, Hyderabad, Chennai, Pune, Jaipur, Kochi, Ahmedabad, Varanasi, Panaji, Lucknow, and Kolkata.`,
      actions: [{ label: "Browse all in Discover", type: "view", value: "discover" }]
    };
  }

  // 15. Strict scope fallback: only answer questions about events & event management
  return {
    text: `I can only answer questions about Gatherly events and event management — such as specific events, cities, categories, ticket prices, your bookings, cancellations, hosting, or admin tools. Please ask an event-related question.`
  };
}
