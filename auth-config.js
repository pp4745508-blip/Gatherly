window.gatherlyDemo = {
  accounts: {
    user: { username: "user", password: "UserDemo2026!", name: "Event Seeker", email: "user@gatherly.example" },
    admin: { username: "admin", password: "AdminDemo2026!", name: "Gatherly Admin", email: "admin@gatherly.example" },
    organizer: { username: "organizer", password: "OrganizerDemo2026!", name: "Gatherly Organizer", email: "organizer@gatherly.example" }
  },
  hasSession() {
    const role = sessionStorage.getItem("gatherly-demo-role");
    return sessionStorage.getItem("gatherly-demo-authenticated") === "true" &&
      Object.prototype.hasOwnProperty.call(this.accounts, role);
  },
  authenticate(role, username, password) {
    const account = this.accounts[role];
    if (!account || username !== account.username || password !== account.password) return null;
    sessionStorage.setItem("gatherly-demo-username", account.username);
    sessionStorage.setItem("gatherly-demo-role", role);
    sessionStorage.setItem("gatherly-demo-authenticated", "true");
    return account;
  }
};
