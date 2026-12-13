import { Component } from "react";
import Icon from "./Icon.jsx";

/** Menangkap error render satu halaman agar menu, navigasi, dan asisten AI tetap bisa dipakai. */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.error("[admin] halaman gagal ditampilkan:", error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div
        role="alert"
        className="mx-auto mt-10 max-w-md rounded-2xl bg-white p-6 text-center shadow-card ring-1 ring-line/60"
      >
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-red-soft text-red">
          <Icon name="alert" size={24} />
        </span>
        <h2 className="mt-3 text-xl text-espresso">
          Halaman ini gagal ditampilkan
        </h2>
        <p className="mt-1 text-sm text-muted">
          Menu lain tetap bisa dibuka. Muat ulang halaman, atau tanyakan ke
          asisten AI bila Anda butuh angkanya sekarang.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-espresso px-4 text-sm font-bold text-cream focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
        >
          <Icon name="refresh" size={16} /> Muat ulang
        </button>
      </div>
    );
  }
}
