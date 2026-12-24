// Keep only enquiries whose reminder time has passed, then set the time of the next one.
const settings = $('Settings').first().json;
const now = DateTime.now().setZone(settings.timezone);
if (now.weekday > 5) return [];

return $input.all()
  .map((item, index) => ({ json: item.json, pairedItem: index }))
  .filter(({ json }) => json.enquiry_id
    && Number(json.reminders) < Number(settings.maxReminders)
    && new Date(json.remind_at) <= new Date())
  .map(({ json, pairedItem }) => ({
    json: { ...json, next_reminders: Number(json.reminders) + 1, next_remind_at: now.plus({ hours: 24 }).toUTC().toISO() },
    pairedItem,
  }));
