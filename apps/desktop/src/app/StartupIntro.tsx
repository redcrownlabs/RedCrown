import { WindowControls } from "../shared/ui/WindowControls";

export function StartupIntro({
  error,
  leaving,
  onExited,
}: {
  error?: string;
  leaving: boolean;
  onExited: () => void;
}) {
  return (
    <div
      className={`startup-shell${leaving ? " is-leaving" : ""}`}
      onAnimationEnd={(event) => {
        if (leaving && event.target === event.currentTarget) onExited();
      }}
    >
      <header className="startup-titlebar">
        <div className="startup-brand" aria-hidden="true" />
        <WindowControls />
      </header>
      <main className="startup-stage">
        <div className="startup-orbit" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <img className="startup-mark" src="/redcrown-mark.svg" alt="" />
        <span className="visually-hidden" role="status">RedCrown is starting</span>
        {error && <p className="startup-error" role="alert">{error}</p>}
      </main>
    </div>
  );
}
