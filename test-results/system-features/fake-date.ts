// Pins "now" to ?date=YYYY-MM-DD and ?time=HH:MM so Friday can be previewed.
const params = new URLSearchParams(location.search);
const date = params.get("date");
const time = params.get("time");
if (date || time) {
  const target = new Date();
  if (date) {
    const [y, m, d] = date.split("-").map(Number);
    target.setFullYear(y, m - 1, d);
  }
  if (time) {
    const [hours, minutes] = time.split(":").map(Number);
    target.setHours(hours, minutes || 0, 0, 0);
  }
  const offset = target.getTime() - Date.now();
  const RealDate = Date;
  class PreviewDate extends RealDate {
    constructor(...args: unknown[]) {
      if (args.length === 0) super(RealDate.now() + offset);
      else super(...(args as [string]));
    }
    static now() {
      return RealDate.now() + offset;
    }
  }
  globalThis.Date = PreviewDate as DateConstructor;
}
export {};
