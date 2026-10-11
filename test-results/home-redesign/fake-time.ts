// Pins "now" to ?time=HH:MM so every part of the day can be previewed.
const time = new URLSearchParams(location.search).get("time");
if (time) {
  const [hours, minutes] = time.split(":").map(Number);
  const target = new Date();
  target.setHours(hours, minutes || 0, 0, 0);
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
