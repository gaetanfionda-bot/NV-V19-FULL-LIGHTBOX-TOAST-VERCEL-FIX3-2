import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getCarouselSelection, getProducts, refreshProductsFromDB } from "./lib/store.js";
import { hasSupabaseConfig } from "./lib/supabaseClient.js";

export default function NightVisionSite() {

  return (
    <div className="w-full min-h-screen bg-black text-white font-cinzel tracking-wide antialiased">
      <Header />
      {/* Espace pour compenser l'en-tête fixe */}
      <div className="h-20" />
      <NeonBandeau />
      <HeroSection />

      <SectionReveal><SolutionsSection /></SectionReveal>
      {/* ✅ Avantages juste sous les 3 vignettes */}
      <SectionReveal><AvantagesSection /></SectionReveal>
      {/* ✅ Nos modèles sous Avantages */}
      <SectionReveal><ModelsSection /></SectionReveal>
      <SectionReveal><GalerieSection /></SectionReveal>
      <SectionReveal><ContactSection /></SectionReveal>

      <FooterSection />
    </div>
  );
}

/* BANDEAU (entre le header et le hero) */
function NeonBandeau() {
  return (
    <div className="nv-bandeau-wrap" aria-hidden="true">
      <div className="nv-bandeau" />
    </div>
  );
}

/* Fade-in wrapper on scroll */
function SectionReveal({ children }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setVisible(true);
        });
      },
      { threshold: 0.15 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <section ref={ref} className={`reveal ${visible ? "show" : ""}`}>
      {children}
    </section>
  );
}

/* HEADER */
function Header() {
  return (
    <header className="nv-header fixed inset-x-0 top-0 z-50 h-20">
      <div className="mx-auto max-w-7xl px-4 md:px-6 h-full">
        <div className="flex h-full items-center justify-between gap-4">
          {/* Gauche : logo + titre + ESHOP (néon clignotant) */}
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/" className="flex items-center gap-3">
              <img
                src="/assets/LOGO.png.png"
                alt="Night Vision Logo"
                className="nv-radius glow-pulse h-12 w-12 md:h-14 md:w-14"
              />
              <span className="nv-brand-title text-left whitespace-nowrap hidden sm:inline">
                NIGHT VISION
              </span>
            </Link>

            <Link
              to="/eshop"
              className="nv-radius halo-sync nv-neon-blink bg-[#CC1010] px-3 md:px-4 py-2 text-[10px] md:text-xs text-white whitespace-nowrap"
              aria-label="Aller à l'e-shop"
            >
              ESHOP
            </Link>
          </div>

          {/* Centre : navigation */}
          <nav className="hidden md:flex flex-1 items-center justify-center gap-8 text-[10px] md:text-xs text-neutral-300">
            <a href="#solutions" className="hover:text-white">SOLUTIONS</a>
            <a href="#avantages" className="hover:text-white">AVANTAGES</a>
            <a href="#galerie" className="hover:text-white">GALERIE</a>
            <a href="#contact" className="hover:text-white">CONTACT</a>
            <Link to="/admin" className="hover:text-white">ADMIN</Link>
          </nav>

          {/* Droite : CTA */}
          <div className="flex justify-end">
            <a
              href="#contact"
              className="nv-radius halo-sync bg-[#CC1010] px-3 md:px-4 py-2 text-[10px] md:text-xs text-white whitespace-nowrap"
            >
              <span className="hidden sm:inline">ÉQUIPER MON CLUB</span>
              <span className="sm:hidden">ÉQUIPER</span>
            </a>
          </div>
        </div>
      </div>
    </header>
  );
}


/* HERO */
function HeroSection() {
  return (
    <section className="relative z-10 py-16 text-center">
      {/* IMPORTANT: le fond (absolute) devait passer en pointer-events-none sinon il "mange" les clics */}
      <div
        className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(circle_at_center,rgba(204,16,16,0.22)_0%,transparent_70%)] blur-3xl"
        aria-hidden="true"
      />

      <div className="relative z-10">
        <h1 className="logo-animated text-5xl md:text-6xl font-bold leading-tight tracking-[0.3em]">
          NIGHT VISION
        </h1>

        <h2 className="title-halo mt-8 bg-gradient-to-r from-[#CC1010] to-[#ff3b3b] bg-clip-text text-3xl md:text-4xl font-bold text-transparent leading-tight">
          DISTRIBUTEURS AUTOMATIQUES DE LUNETTES
        </h2>

        <p className="mt-4 text-xl md:text-2xl text-neutral-300">
          POUR CLUBS, BARS ET FESTIVALS
        </p>

        {/* Boutons déplacés dans la navbar (en haut) */}
      </div>
    </section>
  );
}

/* SOLUTIONS */
function SolutionsSection() {
  const solutions = [
     {
      img: "/assets/PETITS-CLUBS-BARS.png",
      title: "PETITS CLUBS / BARS",
      desc: " CAPACITÉ 40 LUNETTES ",
      cta: "ÉQUIPER MON CLUB",
    },
    {
      img: "/assets/CLUBS.png",
      title: "CLUBS",
      desc: " CAPACITÉ 120 LUNETTES ",
      cta: "ÉQUIPER MON CLUB",
    },
    {
      img: "/assets/FESTIVALS.png",
      title: "FESTIVALS",
      desc: " CAPACITÉ 600 LUNETTES ",
      cta: "ÉQUIPER MON FESTIVAL",
    },
  ];

  return (
    <section
      id="solutions"
      className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-6 pb-24 md:grid-cols-3"
    >
      {solutions.map(({ img, title, desc, cta }) => (
        <div
          key={title}
          // ✅ HALO ROUGE SUPPRIMÉ (hover shadow enlevé)
          className="card rounded-2xl overflow-hidden transition-all flex flex-col"
        >
          <div className="relative">
            <img
              src={img}
              alt={title}
              className="w-full h-[450px] object-cover opacity-90"
            />
            {/* ✅ HALO ROUGE SUPPRIMÉ (overlay rouge enlevé) */}
            {/* <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(204,16,16,0.28)_0%,transparent_70%)] mix-blend-screen blur-xl" /> */}
          </div>

          <div className="p-6 text-center flex flex-col flex-1">
            <h3 className="text-xl md:text-2xl text-[#CC1010] mb-2">
              {title}
            </h3>
            <p className="text-neutral-300 text-[11px] md:text-sm mb-6 normal-case">
              {desc}
            </p>
            <a
              href="#contact"
              className="halo-sync inline-block rounded-lg bg-[#CC1010] px-6 py-2 text-white mt-auto text-[10px] md:text-xs"
            >
              {cta}
            </a>
          </div>
        </div>
      ))}
    </section>
  );
}


/* MODÈLES */
function ModelsSection() {
  const trackRef = useRef(null);
  const [items, setItems] = useState([]);

  function normalizeDataUrl(src) {
    if (!src || typeof src !== "string") return "";
    const s = src.trim();
    if (!s) return "";
    // Already a data URL or an http(s) URL
    if (s.startsWith("data:") || s.startsWith("http://") || s.startsWith("https://")) return s;
    // Allow absolute paths from /public
    return s;
  }

  useEffect(() => {
    let mounted = true;

    const refresh = async () => {
      // ✅ Sur mobile (ou nouveau device), la home n'avait pas forcément le cache local.
      // Si Supabase est configuré, on warm les produits depuis la DB.
      if (hasSupabaseConfig()) {
        try {
          await refreshProductsFromDB();
        } catch {
          // ignore
        }
      }

      const all = getProducts();
      const active = (Array.isArray(all) ? all : []).filter((p) => p?.active !== false);

      // ✅ Priorité 1 : si la DB expose un flag `carousel` sur les produits, on l'utilise (cross-device).
      const dbSelected = active.filter((p) => p?.carousel === true);

      // ✅ Fallback : sélection locale (ancien comportement)
      const picks = getCarouselSelection();
      const selectedIds = Object.keys(picks || {}).filter((id) => picks?.[id]);
      const lsSelected = selectedIds.length ? active.filter((p) => !!picks?.[p.id]) : [];

      // ✅ Si rien n'est sélectionné (DB + local), on affiche les actifs pour éviter une home "vide".
      const next = (dbSelected.length ? dbSelected : (lsSelected.length ? lsSelected : active)).slice(0, 12);
      if (mounted) setItems(next);
    };

    refresh();
    window.addEventListener("nv_products_updated", refresh);
    return () => {
      mounted = false;
      window.removeEventListener("nv_products_updated", refresh);
    };
  }, []);

  function scroll(dir) {
    // Scroll by roughly one card (responsive)
    const el = trackRef.current;
    if (!el) return;
    const card = el.querySelector("[data-model-card]");
    const w = card ? card.getBoundingClientRect().width : 360;
    el.scrollBy({ left: dir * (w + 24), behavior: "smooth" });
  }

  return (
    <section className="mx-auto max-w-7xl px-6 pb-20">
      <h2 className="title-halo text-3xl text-center mb-10">NOS MODÈLES</h2>

      {items.length === 0 && (
        <div className="text-center text-white/60 text-sm mb-8">
          Aucun modèle sélectionné pour le carrousel (Admin → Produits)
        </div>
      )}

      <div className="relative">
        {/* Arrows aligned to thumbnail height */}
        {items.length > 1 && (
          <>
<button
          type="button"
          onClick={() => scroll(-1)}
          className="hidden md:flex absolute left-0 top-1/2 -translate-y-1/2 z-10 rounded-xl border border-neutral-800 bg-black/50 px-4 py-3 text-neutral-200 hover:border-neutral-600"
          aria-label="Précédent"
        >
          ‹
        </button>
        <button
          type="button"
          onClick={() => scroll(1)}
          className="hidden md:flex absolute right-0 top-1/2 -translate-y-1/2 z-10 rounded-xl border border-neutral-800 bg-black/50 px-4 py-3 text-neutral-200 hover:border-neutral-600"
          aria-label="Suivant"
        >
          ›
        </button>
          </>
        )}

        <div
          ref={trackRef}
          className="flex gap-6 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-2"
          style={{ scrollbarWidth: "none" }}
        >
          {(items.length ? items : []).map((p) => {
            const img = normalizeDataUrl(p?.images?.[0] || p?.image || p?.image_url || "");
            return (
              <div key={p.id} className="snap-start shrink-0 w-[280px] md:w-[420px]" data-model-card>
                <div className="card rounded-2xl overflow-hidden border border-neutral-800 bg-black/40">
                  <img
                    src={img}
                    alt={p?.name || "Modèle"}
                    className="w-full h-[264px] md:h-[336px] object-contain scale-[1.2]"
                    loading="lazy"
                  />
                </div>

                <div className="mt-3 flex items-center justify-between gap-3">
                  <div className="text-neutral-200 text-xs md:text-sm truncate">
                    {p?.name || "Modèle"}
                  </div>
                  <Link
                    to="/eshop"
                    className="rounded-xl border border-neutral-800 bg-black/40 px-4 py-2 text-[10px] md:text-xs tracking-widest hover:border-neutral-600"
                  >
                    COMMANDER
                  </Link>
                </div>
              </div>
            );
          })}
        </div>

        {/* edge fade */}
        <div className="pointer-events-none absolute inset-y-0 left-0 w-14 bg-gradient-to-r from-black to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-14 bg-gradient-to-l from-black to-transparent" />
      </div>

      <div className="mt-8 text-center">
        <Link
          to="/eshop"
          className="halo-sync inline-block rounded-xl bg-[#CC1010] px-6 py-3 text-white text-[10px] md:text-xs tracking-widest"
        >
          ESHOP
        </Link>
      </div>
    </section>
  );
}


/* AVANTAGES */
function AvantagesSection() {
  const avantages = [
    {
      title: "REVENU SUPPLÉMENTAIRE",
    },
    {
      title: "MEILLEURE EXPÉRIENCE CLIENT",
    },
    {
      title: "PAIEMENT SANS CONTACT",
    },
    {
      title: "INSTALLATION CLÉ EN MAIN",
    },
  ];

  return (
    <section
      id="avantages"
      className="mx-auto max-w-7xl px-6 pb-16 text-center"
    >
      <h2 className="title-halo text-3xl mb-10">AVANTAGES</h2>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {avantages.map(({ title, desc }) => (
          <div
            key={title}
            className="card rounded-2xl p-8 hover:shadow-[0_0_45px_rgba(204,16,16,0.35)] text-center"
          >
            <h3 className="halo-sync text-[#CC1010] text-sm md:text-base mb-3 leading-tight">
              {title}
            </h3>
            <p className="text-neutral-300 text-[10px] md:text-sm leading-relaxed normal-case">
              {desc}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* GALERIE / IMMERSION LIVE */
function GalerieSection() {
  return (
    <section id="galerie" className="mx-auto max-w-7xl px-6 py-16">
      <h2 className="title-halo text-center text-3xl mb-8">IMMERSION LIVE</h2>
      <ImmersionLive />
    </section>
  );
}

/* IMMERSION LIVE slider panoramique */
function ImmersionLive() {
  const frames = [
    "/assets/immersion-1.png",
    "/assets/immersion-2.png",
    "/assets/immersion-3.png",
    "/assets/immersion-4.png",
  ];

  const [index, setIndex] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setIndex((i) => (i + 1) % frames.length);
    }, 4000);
    return () => clearInterval(id);
  }, [frames.length]);

  return (
    <div className="rounded-2xl overflow-hidden border border-neutral-800 bg-black/40 p-4">
      <div className="relative w-full overflow-hidden rounded-xl border border-neutral-800 group hover:shadow-[0_0_60px_rgba(204,16,16,0.55)] hover:border-[#CC1010]/60 transition-all duration-700">

        <div className="nv-immersion-wrapper">
          {frames.map((src, i) => (
            <img
              key={i}
              src={src}
              alt={`Night Vision Live ${i + 1}`}
              className={`nv-immersion-img ${i === index ? "active" : ""}`}
            />
          ))}
        </div>

        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-4 flex flex-col items-center text-center">
          <span className="text-[#CC1010] text-base md:text-lg font-bold tracking-[0.3em] drop-shadow-[0_0_20px_rgba(204,16,16,0.6)]">
            NIGHT VISION
          </span>
                  </div>
      </div>
    </div>
  );
}

/* CONTACT */
function ContactSection() {
  return (
    <section
      id="contact"
      className="mx-auto max-w-3xl px-6 py-20 text-center"
    >
      <h2 className="title-halo text-3xl mb-6">
        DEMANDER UNE INSTALLATION
      </h2>
      <p className="text-neutral-300 mb-10 text-xs md:text-sm normal-case">
        REJOIGNEZ LES LIEUX ÉQUIPÉS NIGHT VISION ET OFFREZ À VOS CLIENTS
        UNE EXPÉRIENCE UNIQUE.
      </p>
      <InstallForm />
    </section>
  );
}

function InstallForm() {
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");
  const [phoneError, setPhoneError] = useState("");

  function validatePhone(value) {
    if (!value) return true;
    const regex = /^\+?[0-9\s().-]{6,20}$/;
    return regex.test(value);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErr("");
    setPhoneError("");

    const tel = e.target.Telephone.value;
    if (!validatePhone(tel)) {
      setPhoneError("Format de téléphone invalide (ex: +33 6 12 34 56 78)");
      return;
    }

    try {
      const form = e.currentTarget;
      const data = new FormData(form);
      await fetch("/", { method: "POST", body: data });
      setSent(true);
      form.reset();
    } catch {
      setErr("Problème lors de l'envoi. Réessaie.");
    }
  }

  if (sent) {
    return (
      <div className="rounded-2xl border border-neutral-800 bg-neutral-950 p-8">
        <p className="text-[#CC1010]">✔ DEMANDE ENVOYÉE</p>
        <p className="mt-2 text-neutral-300 text-[11px] md:text-sm normal-case">
          Merci ! Tu recevras un email de confirmation si activé sur Netlify.
        </p>
      </div>
    );
  }

  return (
    <form
      name="installation"
      method="POST"
      data-netlify="true"
      netlify-honeypot="_gotcha"
      onSubmit={handleSubmit}
      className="grid grid-cols-1 gap-4 text-left md:grid-cols-2"
    >
      <input type="hidden" name="form-name" value="installation" />
      <p className="hidden">
        <label>
          Ne pas remplir: <input name="_gotcha" />
        </label>
      </p>

      <input
        name="Etablissement"
        placeholder="Nom de l’établissement"
        required
        className="col-span-2 rounded-xl border border-neutral-800 bg-neutral-950 px-4 py-3 focus:border-[#CC1010]"
      />

      <select
        name="Type"
        className="rounded-xl border border-neutral-800 bg-neutral-950 px-4 py-3 focus:border-[#CC1010]"
      >
        <option>CLUB</option>
        <option>BAR / PETIT CLUB</option>
        <option>FESTIVAL</option>
      </select>

      <input
        name="Ville"
        placeholder="Ville"
        required
        className="rounded-xl border border-neutral-800 bg-neutral-950 px-4 py-3 focus:border-[#CC1010]"
      />

      <div className="flex flex-col">
        <label htmlFor="Capacite" className="mb-1 text-xs md:text-sm text-neutral-400">
          Capacité (nombre de places)
        </label>
        <input
          id="Capacite"
          name="Capacite"
          type="number"
          min="0"
          step="1"
          required
          placeholder="Ex. 1000"
          className="rounded-xl border border-neutral-800 bg-neutral-950 px-4 py-3 focus:border-[#CC1010]"
        />
      </div>

      <input
        name="Telephone"
        type="tel"
        required
        placeholder="Numéro de téléphone (ex: +33 6 12 34 56 78)"
        className={`rounded-xl bg-neutral-950 px-4 py-3 focus:border-[#CC1010] ${
          phoneError
            ? "border-red-500 ring-2 ring-red-500/50 shadow-[0_0_16px_rgba(204,16,16,0.45)]"
            : "border-neutral-800"
        }`}
        aria-invalid={Boolean(phoneError)}
        aria-describedby={phoneError ? "tel-error" : undefined}
      />
      {phoneError && (
        <p id="tel-error" className="col-span-2 text-red-400 text-xs md:text-sm">
          {phoneError}
        </p>
      )}

      <input
        name="Email"
        type="email"
        placeholder="Email"
        required
        // ✅ Sur desktop (2 colonnes), l'email doit se placer sous le téléphone (colonne droite)
        className="col-span-2 rounded-2xl border border-neutral-800 bg-neutral-950 px-4 py-3 focus:border-[#CC1010]"
      />

      <textarea
        name="Message"
        placeholder="Votre message"
        rows={4}
        className="col-span-2 rounded-xl border border-neutral-800 bg-neutral-950 px-4 py-3 focus:border-[#CC1010] normal-case"
      />

      <div className="col-span-2 mt-4 text-center">
        <button
          type="submit"
          className="halo-sync rounded-xl bg-[#CC1010] px-6 py-3 text-white text-xs md:text-sm"
        >
          ENVOYER MA DEMANDE
        </button>
        {err && (
          <p className="mt-3 text-xs md:text-sm text-red-400">{err}</p>
        )}
      </div>
    </form>
  );
}

/* FOOTER */
function FooterSection() {
  return (
    <footer className="border-t border-neutral-900 bg-black py-10 text-center text-[10px] md:text-xs text-neutral-400 tracking-widest">
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 px-4">
        <span className="text-neutral-300">CONTACT@NIGHTVISION.FR</span>
        <span className="text-neutral-700">·</span>
        <Link className="hover:text-white" to="/mentions-legales">MENTIONS LÉGALES</Link>
        <span className="text-neutral-700">·</span>
        <Link className="hover:text-white" to="/confidentialite">CONFIDENTIALITÉ</Link>
        <span className="text-neutral-700">·</span>
        <Link className="hover:text-white" to="/cgv">CGV</Link>
      </div>
      <div className="mt-2">© NIGHT VISION</div>
    </footer>
  );
}
