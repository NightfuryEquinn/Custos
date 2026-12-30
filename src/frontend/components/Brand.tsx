import { Seal } from "./Seal";

/** The seal and wordmark that open the sign-in and unlock screens. */
export function Brand() {
  return (
    <div className="brand">
      <Seal size={40} />
      <span>Hushkeibo</span>
    </div>
  );
}
