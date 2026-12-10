/**
 * Elixir.SaiGon — registration endpoint.
 *
 * Deployed as a Google Apps Script Web App ("Execute as: Me", "Who has access: Anyone").
 * Receives { email, website } from the static site and adds the email as a guest of the
 * meetup event in your Google Calendar. Google then emails the calendar invitation.
 *
 * Requires the Advanced Service "Google Calendar API" (symbol: Calendar, v3) — already
 * declared in appsscript.json.
 */

const CONFIG = {
  // "primary" = the main calendar of the account that deploys this script.
  // For another calendar, paste its Calendar ID (Calendar settings → "Integrate calendar").
  CALENDAR_ID: 'primary',

  // Run `listUpcomingEvents` once (Run button in the editor) and copy the event's id here.
  EVENT_ID: 'PASTE_EVENT_ID_HERE',

  // Registration closes when the meetup ends.
  CLOSE_AT: new Date('2026-12-16T20:30:00+07:00'),

  // Max calendar writes per minute across all visitors (basic abuse protection).
  MAX_PER_MINUTE: 30,
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    // Honeypot filled → silently pretend success so bots learn nothing.
    if (body.website) return json_({ ok: true, status: 'added' });

    const email = String(body.email || '').trim().toLowerCase();
    if (email.length > 254 || !EMAIL_RE.test(email)) return json_({ ok: false, status: 'invalid' });
    if (new Date() > CONFIG.CLOSE_AT) return json_({ ok: false, status: 'closed' });

    const cache = CacheService.getScriptCache();
    const emailKey = 'email:' + email;
    if (cache.get(emailKey)) return json_({ ok: true, status: 'already' });

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(15000)) return json_({ ok: false, status: 'busy' });
    try {
      const minuteKey = 'rate:' + Math.floor(Date.now() / 60000);
      const count = Number(cache.get(minuteKey) || 0);
      if (count >= CONFIG.MAX_PER_MINUTE) return json_({ ok: false, status: 'rate_limited' });
      cache.put(minuteKey, String(count + 1), 120);

      const status = addGuest_(email);
      cache.put(emailKey, '1', 21600); // 6h: skip Calendar API for repeat submissions
      return json_({ ok: true, status: status });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    console.error(err && err.stack ? err.stack : err);
    return json_({ ok: false, status: 'error' });
  }
}

/** Health check: open the /exec URL in a browser → {"ok":true,...}. */
function doGet() {
  return json_({ ok: true, service: 'elixir-saigon-registration', closesAt: CONFIG.CLOSE_AT.toISOString() });
}

/** Adds the guest (if missing). Returns 'added' or 'already'. Must run inside the lock. */
function addGuest_(email) {
  const event = Calendar.Events.get(CONFIG.CALENDAR_ID, CONFIG.EVENT_ID);
  const attendees = event.attendees || [];
  if (attendees.some(function (a) { return String(a.email || '').toLowerCase() === email; })) {
    return 'already';
  }
  attendees.push({ email: email });
  Calendar.Events.patch(
    {
      attendees: attendees,
      guestsCanSeeOtherGuests: false, // guests can't see each other's emails
      guestsCanInviteOthers: false,
    },
    CONFIG.CALENDAR_ID,
    CONFIG.EVENT_ID,
    { sendUpdates: 'all' } // Google emails the invitation to the new guest
  );
  return 'added';
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---------------------------------------------------------------------------
// Helpers to run manually from the Apps Script editor (select function → Run).
// ---------------------------------------------------------------------------

/**
 * Logs calendars you own/edit along with their CALENDAR_ID and events (window Dec 2026–Jan 2027
 * plus the next 50 upcoming events) so you can copy both CALENDAR_ID and EVENT_ID.
 */
function listUpcomingEvents() {
  console.log('Account: %s', Session.getActiveUser().getEmail() || '(unknown)');
  const calRes = Calendar.CalendarList.list({ minAccessRole: 'writer' });
  const cals = calRes.items || [];
  if (!cals.length) {
    console.log('Không tìm thấy calendar nào có quyền chỉnh sửa.');
    return;
  }

  const queries = [
    {
      timeMin: '2026-12-01T00:00:00+07:00',
      timeMax: '2027-02-01T00:00:00+07:00',
      maxResults: 50,
      singleEvents: true,
      orderBy: 'startTime',
    },
    {
      timeMin: new Date().toISOString(),
      maxResults: 50,
      singleEvents: true,
      orderBy: 'startTime',
    },
  ];

  cals.forEach(function (cal) {
    console.log('\n[Calendar] %s%s | CALENDAR_ID = %s',
      cal.summary, cal.primary ? ' (primary)' : '', cal.id);
    const seen = {};
    const events = [];
    queries.forEach(function (opts) {
      const res = Calendar.Events.list(cal.id, opts);
      (res.items || []).forEach(function (ev) {
        if (ev.id && !seen[ev.id]) {
          seen[ev.id] = true;
          events.push(ev);
        }
      });
    });

    if (!events.length) {
      console.log('  (không có sự kiện)');
      return;
    }
    events.forEach(function (ev) {
      console.log('  - %s | %s | EVENT_ID = %s',
        (ev.start && (ev.start.dateTime || ev.start.date)) || '?',
        ev.summary || '(không tiêu đề)',
        ev.id);
    });
  });
}

/** Verifies CONFIG and applies the privacy settings once (no guest added). */
function checkSetup() {
  const ev = Calendar.Events.get(CONFIG.CALENDAR_ID, CONFIG.EVENT_ID);
  Calendar.Events.patch(
    { guestsCanSeeOtherGuests: false, guestsCanInviteOthers: false },
    CONFIG.CALENDAR_ID, CONFIG.EVENT_ID, { sendUpdates: 'none' }
  );
  console.log('OK: "%s" at %s — %s guest(s). Guest list is now hidden.',
    ev.summary, ev.start.dateTime, (ev.attendees || []).length);
}
