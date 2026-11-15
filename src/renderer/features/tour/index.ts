export {
  TourHost,
  type TourEvent,
  type TourHostProps,
  type TourStep,
} from "./components/tour-host";

/** Spread onto the target element: <button {...tourAnchor("sidebar.meetings")} /> */
export function tourAnchor(id: string): { "data-tour-anchor": string } {
  return { "data-tour-anchor": id };
}
