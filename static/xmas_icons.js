// Christmas reaction icons shared by the phone reaction bar and the stage (inline SVG so every TV browser draws them the same).
(function () {
    const wrap = (body, viewBox = "0 0 64 64") => `<svg viewBox="${viewBox}" aria-hidden="true" focusable="false">${body}</svg>`;
    const icons = {
        heart: wrap('<path d="M32 56 8.5 32.5A13 13 0 0 1 32 15a13 13 0 0 1 23.5 17.5Z" fill="#e8344e"/><ellipse cx="19" cy="24" rx="5" ry="3.2" fill="#fff" opacity=".35" transform="rotate(-35 19 24)"/>'),
        santa: wrap('<path d="M12 30C14 13 28 5 44 9l11 17Z" fill="#d62839"/><circle cx="55" cy="27" r="5" fill="#fff"/><circle cx="30" cy="42" r="14" fill="#f6c7a5"/><rect x="9" y="26" width="42" height="9" rx="4.5" fill="#fff"/><path d="M14 42c0 15 10 20 16 20s16-5 16-20c-4 7-10 6-16 6s-12 1-16-6Z" fill="#fff"/><circle cx="25" cy="40" r="2" fill="#2b2b2b"/><circle cx="35" cy="40" r="2" fill="#2b2b2b"/><circle cx="30" cy="46" r="3" fill="#e88b8b"/>'),
        gift: wrap('<rect x="8" y="27" width="48" height="31" rx="3" fill="#d62839"/><rect x="5" y="18" width="54" height="11" rx="3" fill="#e8344e"/><rect x="28" y="18" width="8" height="40" fill="#2fa84f"/><path d="M32 18C24 6 12 8 16 16c2 4 12 3 16 2Zm0 0C40 6 52 8 48 16c-2 4-12 3-16 2Z" fill="#2fa84f"/>'),
        bell: wrap('<path d="M32 11c-12 0-16 12-16 21 0 8-4 12-8 16h48c-4-4-8-8-8-16 0-9-4-21-16-21Z" fill="#f5b82e"/><path d="M23 21c-2 6-2 11-2 17" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".5" fill="none"/><rect x="8" y="46" width="48" height="5" rx="2.5" fill="#d99a14"/><circle cx="32" cy="55" r="5" fill="#d99a14"/><path d="M32 10c-6-8-14-6-10-1Zm0 0c6-8 14-6 10-1Z" fill="#d62839"/><circle cx="32" cy="9" r="3" fill="#b81f31"/>'),
        snowflake: wrap('<g stroke="#e6f6ff" stroke-width="4" stroke-linecap="round" fill="none"><g transform="rotate(0 32 32)"><path d="M32 32V5M32 13l-7-6M32 13l7-6M32 22l-6-5M32 22l6-5"/></g><g transform="rotate(60 32 32)"><path d="M32 32V5M32 13l-7-6M32 13l7-6M32 22l-6-5M32 22l6-5"/></g><g transform="rotate(120 32 32)"><path d="M32 32V5M32 13l-7-6M32 13l7-6M32 22l-6-5M32 22l6-5"/></g><g transform="rotate(180 32 32)"><path d="M32 32V5M32 13l-7-6M32 13l7-6M32 22l-6-5M32 22l6-5"/></g><g transform="rotate(240 32 32)"><path d="M32 32V5M32 13l-7-6M32 13l7-6M32 22l-6-5M32 22l6-5"/></g><g transform="rotate(300 32 32)"><path d="M32 32V5M32 13l-7-6M32 13l7-6M32 22l-6-5M32 22l6-5"/></g></g><circle cx="32" cy="32" r="4" fill="#9fd8ff"/>'),
        star: wrap('<path d="M32.0 6.0 L39.1 24.3 L58.6 25.3 L43.4 37.7 L48.5 56.7 L32.0 46.0 L15.5 56.7 L20.6 37.7 L5.4 25.3 L24.9 24.3 Z" fill="#ffd84f" stroke="#f5a623" stroke-width="2" stroke-linejoin="round"/>'),
        snowman: wrap('<circle cx="32" cy="46" r="15" fill="#f4f8ff"/><circle cx="32" cy="24" r="11" fill="#f4f8ff"/><rect x="24" y="2" width="16" height="10" rx="1" fill="#1e1e2a"/><rect x="19" y="11" width="26" height="3" rx="1.5" fill="#1e1e2a"/><circle cx="28" cy="22" r="1.8" fill="#1e1e2a"/><circle cx="36" cy="22" r="1.8" fill="#1e1e2a"/><path d="m32 25 10 2-10 2Z" fill="#f28c28"/><rect x="20" y="32" width="24" height="5" rx="2.5" fill="#d62839"/><rect x="34" y="34" width="6" height="12" rx="2" fill="#d62839"/><circle cx="32" cy="45" r="2" fill="#1e1e2a"/><circle cx="32" cy="52" r="2" fill="#1e1e2a"/>'),
        candy_cane: wrap('<path d="M24 58V22a10 10 0 0 1 20 0v4" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/><path d="M24 58V22a10 10 0 0 1 20 0v4" fill="none" stroke="#d62839" stroke-width="9" stroke-dasharray="5 6"/>'),
    };
    const santaHat = wrap('<path d="M4 40C8 18 26 6 46 12l12 20Z" fill="#d62839"/><circle cx="58" cy="33" r="6" fill="#fff"/><rect x="0" y="36" width="50" height="12" rx="6" fill="#fff"/>', "0 0 64 50");
    window.ParaokeXmasIcons = {
        order: ["heart", "santa", "gift", "bell", "snowflake", "star", "snowman", "candy_cane"],
        labels: {heart: "Heart", santa: "Santa", gift: "Gift", bell: "Bell", snowflake: "Snowflake", star: "Star", snowman: "Snowman", candy_cane: "Candy cane"},
        icons,
        santaHat,
        get(id) { return icons[id] || ""; },
    };
})();
