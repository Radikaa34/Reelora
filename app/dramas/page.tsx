
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { gsap } from "gsap";
import Link from "next/link";

import SakuraFall from "./sakura/SakuraFall";
import SakuraPortal from "./sakura/SakuraPortal";
import "./dramas.css";
import ReeloraNavbar from "../components/ReeloraNavbar";

type Drama = {
  id: number;
  title: string;
  originalTitle: string;
  poster: string | null;
  backdrop: string | null;
  year: string;
  rating: number;
  overview: string;
  genres: number[];
  popularity: number;
};

type DramaCastMember = {
  id: number;
  name: string;
  character: string;
  profile: string | null;
  order: number;
};

type DramaResponse = {
  dramas: Drama[];
  page: number;
  totalPages: number;
  totalResults: number;
};

const categories = [
  { label: "Trending", value: "trending" },
  { label: "Popular", value: "popular" },
  { label: "Top Rated", value: "topRated" },
  { label: "Airing Today", value: "airingToday" },
  { label: "On TV", value: "onTheAir" },
];

const moods = [
  { label: "Romance", genre: "10766", emoji: "♡", tone: "romance" },
  { label: "Heartbreak", genre: "18", emoji: "雨", tone: "heartbreak" },
  { label: "Mystery", genre: "9648", emoji: "◈", tone: "mystery" },
  { label: "Action", genre: "10759", emoji: "⚡", tone: "action" },
  { label: "Fantasy", genre: "10765", emoji: "✧", tone: "fantasy" },
  { label: "Comedy", genre: "35", emoji: "☀", tone: "comedy" },
];

const genreNames: Record<number, string> = {
  10759: "Action & Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  10751: "Family",
  10762: "Kids",
  9648: "Mystery",
  10763: "News",
  10764: "Reality",
  10765: "Sci-Fi & Fantasy",
  10766: "Soap",
  10767: "Talk",
  10768: "War & Politics",
  37: "Western",
};

export default function DramasPage() {
  const [dramas, setDramas] = useState<Drama[]>([]);
  const [category, setCategory] = useState("trending");
  const [search, setSearch] = useState("");
  const [activeGenre, setActiveGenre] = useState("");
  const [selectedDrama, setSelectedDrama] = useState<Drama | null>(null);
  const [savedDramas, setSavedDramas] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [cast, setCast] = useState<DramaCastMember[]>([]);
  const [castLoading, setCastLoading] = useState(false);
  const [castError, setCastError] = useState("");

  // Sakura intro: avoid accessing sessionStorage during rendering.
  const [showIntro, setShowIntro] = useState(false);
  const [introReady, setIntroReady] = useState(false);

  useEffect(() => {
    const alreadySeen =
      sessionStorage.getItem("reelora-dramas-intro-seen") === "true";

    setShowIntro(!alreadySeen);
    setIntroReady(true);
  }, []);

  const finishIntro = useCallback(() => {
    sessionStorage.setItem("reelora-dramas-intro-seen", "true");
    setShowIntro(false);
  }, []);

  // Open a drama and add its ID to browser history.
  function openDrama(drama: Drama) {
    const url = new URL(window.location.href);
    url.searchParams.set("drama", String(drama.id));

    window.history.pushState(
      {
        ...window.history.state,
        reeloraModal: {
          type: "drama",
          id: drama.id,
          item: drama,
        },
      },
      "",
      `${url.pathname}${url.search}${url.hash}`
    );

    setSelectedDrama(drama);
  }

  // Close the drama modal and remove its URL parameter.
  function closeDrama() {
    const url = new URL(window.location.href);
    url.searchParams.delete("drama");

    window.history.replaceState(
      {
        ...window.history.state,
        reeloraModal: null,
      },
      "",
      `${url.pathname}${url.search}${url.hash}`
    );

    setSelectedDrama(null);
  }

  // Restore the selected drama when returning with browser Back.
  useEffect(() => {
    function restoreDrama() {
      const params = new URLSearchParams(window.location.search);
      const dramaId = Number(params.get("drama"));

      if (!dramaId) {
        setSelectedDrama(null);
        return;
      }

      const historyDrama = window.history.state?.reeloraModal?.item as
        | Drama
        | undefined;

      if (historyDrama?.id === dramaId) {
        setSelectedDrama(historyDrama);
        return;
      }

      const drama = dramas.find((item) => item.id === dramaId);

      if (drama) {
        setSelectedDrama(drama);
      }
    }

    restoreDrama();

    window.addEventListener("popstate", restoreDrama);

    return () => {
      window.removeEventListener("popstate", restoreDrama);
    };
  }, [dramas]);

  // Fetch dramas.
  useEffect(() => {
    const controller = new AbortController();

    async function fetchDramas() {
      setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams({
          category,
          page: String(page),
        });

        if (search.trim()) params.set("search", search.trim());
        if (activeGenre) params.set("genre", activeGenre);

        const response = await fetch(`/api/dramas?${params.toString()}`, {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Unable to load dramas. Please try again.");
        }

        const data: DramaResponse = await response.json();

        setDramas(data.dramas || []);
        setTotalPages(data.totalPages || 1);
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    const timeout = window.setTimeout(fetchDramas, search ? 400 : 0);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [category, search, activeGenre, page]);

  // Animate drama cards.
  useEffect(() => {
    if (loading || !dramas.length) return;

    const cards = gsap.utils.toArray<HTMLElement>(".drama-card");

    gsap.fromTo(
      cards,
      { opacity: 0, y: 22 },
      {
        opacity: 1,
        y: 0,
        duration: 0.5,
        stagger: 0.045,
        ease: "power2.out",
        clearProps: "all",
      }
    );
  }, [dramas, loading]);

  // Fetch cast for the selected drama.
  useEffect(() => {
    if (!selectedDrama) {
      setCast([]);
      setCastError("");
      setCastLoading(false);
      return;
    }

    const controller = new AbortController();
    const dramaId = selectedDrama.id;

    async function fetchCast() {
      setCastLoading(true);
      setCastError("");
      setCast([]);

      try {
        const response = await fetch(
          `/api/dramas/${dramaId}/credits`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error("Unable to load the cast.");
        }

        const data: { cast?: DramaCastMember[] } =
          await response.json();

        setCast(data.cast || []);
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setCastError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setCastLoading(false);
        }
      }
    }

    fetchCast();

    return () => controller.abort();
  }, [selectedDrama]);

  const featuredDrama = dramas[0];
  const displayedDramas = useMemo(() => dramas, [dramas]);

  function changeCategory(value: string) {
    setCategory(value);
    setPage(1);
    setActiveGenre("");
  }

  function changeGenre(value: string) {
    setActiveGenre((current) =>
      current === value ? "" : value
    );
    setPage(1);
  }

  function toggleWatchlist(dramaId: number) {
    setSavedDramas((current) =>
      current.includes(dramaId)
        ? current.filter((id) => id !== dramaId)
        : [...current, dramaId]
    );
  }

  return (
    <main className="dramas-page">
      {introReady && showIntro && (
        <SakuraPortal onDone={finishIntro} />
      )}

      <SakuraFall />

      {introReady && !showIntro && <ReeloraNavbar />}

      <section className="dramas-hero">
        {featuredDrama &&
          (featuredDrama.backdrop || featuredDrama.poster) && (
            <img
              className={`dramas-hero__art ${
                featuredDrama.backdrop
                  ? ""
                  : "dramas-hero__art--poster"
              }`}
              src={featuredDrama.backdrop || featuredDrama.poster || ""}
              alt=""
            />
          )}

        <div className="dramas-hero__rain" />
        <div className="dramas-hero__glow" />

        <div className="dramas-hero__content">
          <p className="hero-eyebrow">
            <span className="eyebrow-line" />
            THE REELORA DRAMA COLLECTION
          </p>

          <p className="hero-kicker">
            LET EVERY FEELING FIND A STORY
          </p>

          <h1>
            Stories that
            <br />
            <span>stay with you.</span>
          </h1>

          {featuredDrama ? (
            <div className="featured-information">
              <h2>{featuredDrama.title}</h2>

              <div className="featured-meta">
                <span>{featuredDrama.year || "—"}</span>
                <span className="meta-dot">•</span>
                <span>★ {featuredDrama.rating.toFixed(1)}</span>

                {(featuredDrama.genres ?? [])
                  .slice(0, 2)
                  .map((id) => (
                    <span key={id} className="hero-genre">
                      {genreNames[id] || "Drama"}
                    </span>
                  ))}
              </div>

              <p className="featured-description">
                {featuredDrama.overview ||
                  "A story waiting to be discovered."}
              </p>

              <div className="hero-actions">
                <button
                  className="primary-button"
                  onClick={() => openDrama(featuredDrama)}
                >
                  <span>▶</span> Explore drama
                </button>

                <button
                  className="secondary-button"
                  onClick={() => toggleWatchlist(featuredDrama.id)}
                >
                  {savedDramas.includes(featuredDrama.id)
                    ? "✓ Added"
                    : "+ My List"}
                </button>
              </div>
            </div>
          ) : (
            <p className="hero-placeholder">
              {loading
                ? "Finding stories for you..."
                : "Find something worth remembering."}
            </p>
          )}
        </div>

        <div className="dramas-hero__side-note">
          A LITTLE RAIN. A THOUSAND FEELINGS.
        </div>

        <div className="dramas-hero__rain-label">
          01 — THE BEGINNING
        </div>
      </section>

      <section className="dramas-discovery">
        <div className="section-heading">
          <div>
            <p className="section-eyebrow">A WORLD OF FEELINGS</p>
            <h2>
              Find your next <span>favorite.</span>
            </h2>
          </div>

          <p className="section-side-note">
            For the stories that make you laugh, cry, and stay up
            for one more episode.
          </p>
        </div>

        <div className="drama-search">
          <span className="search-symbol">⌕</span>

          <input
            type="search"
            placeholder="Search for a drama, a story, a feeling..."
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />

          {search && (
            <button
              onClick={() => {
                setSearch("");
                setPage(1);
              }}
              aria-label="Clear search"
            >
              ×
            </button>
          )}
        </div>

        <div className="mood-section">
          <div className="subsection-heading">
            <h3>What are you in the mood for?</h3>
            <span>CHOOSE YOUR FEELING</span>
          </div>

          <div className="mood-list">
            {moods.map((mood) => (
              <button
                key={mood.genre}
                className={`mood-card mood-${mood.tone} ${
                  activeGenre === mood.genre ? "mood-active" : ""
                }`}
                onClick={() => changeGenre(mood.genre)}
                aria-pressed={activeGenre === mood.genre}
              >
                <span className="mood-icon">{mood.emoji}</span>
                <span className="mood-name">{mood.label}</span>
                <span className="mood-arrow">↗</span>
              </button>
            ))}
          </div>
        </div>

        <div className="catalog-heading">
          <div>
            <p className="section-eyebrow">
              CURATED FOR YOUR SCREEN
            </p>

            <h2>
              {search
                ? "Search results"
                : activeGenre
                  ? `${
                      moods.find((m) => m.genre === activeGenre)?.label
                    } dramas`
                  : "Explore dramas"}
            </h2>
          </div>
        </div>

        <div className="drama-tabs">
          {categories.map((item) => (
            <button
              key={item.value}
              className={
                category === item.value ? "tab-active" : ""
              }
              onClick={() => changeCategory(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="dramas-loading">
            <div className="loading-orbit" />
            <p>Preparing your next story...</p>
          </div>
        ) : error ? (
          <div className="dramas-message">
            <p>{error}</p>
            <button onClick={() => setPage(1)}>Try again</button>
          </div>
        ) : displayedDramas.length === 0 ? (
          <div className="dramas-message">
            <h3>No dramas found</h3>
            <p>Try another search or choose a different mood.</p>

            <button
              onClick={() => {
                setSearch("");
                setActiveGenre("");
                setPage(1);
              }}
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="drama-grid">
            {displayedDramas.map((drama) => (
              <article className="drama-card" key={drama.id}>
                <button
                  className="drama-poster-button"
                  onClick={() => openDrama(drama)}
                  aria-label={`View ${drama.title} details`}
                >
                  <div className="drama-poster">
                    {drama.poster ? (
                      <img
                        src={drama.poster}
                        alt={drama.title}
                        loading="lazy"
                      />
                    ) : (
                      <div className="poster-fallback">
                        REELORA
                      </div>
                    )}

                    <div className="poster-overlay">
                      <span className="poster-play">▶</span>
                      <span>VIEW DETAILS</span>
                    </div>

                    <span className="poster-rating">
                      ★ {drama.rating.toFixed(1)}
                    </span>
                  </div>
                </button>

                <div className="drama-card-info">
                  <div>
                    <h3>{drama.title}</h3>
                    <p>{drama.year || "—"}</p>
                  </div>

                  <button
                    className={`save-drama ${
                      savedDramas.includes(drama.id) ? "saved" : ""
                    }`}
                    onClick={() => toggleWatchlist(drama.id)}
                    aria-label={
                      savedDramas.includes(drama.id)
                        ? "Remove from My List"
                        : "Add to My List"
                    }
                  >
                    {savedDramas.includes(drama.id) ? "✓" : "+"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        {!loading && !search && totalPages > 1 && (
          <div className="pagination">
            <button
              disabled={page <= 1}
              onClick={() => {
                setPage((current) => current - 1);
                window.scrollTo({
                  top: 650,
                  behavior: "smooth",
                });
              }}
            >
              ← Previous
            </button>

            <span>
              Page {page} of {totalPages}
            </span>

            <button
              disabled={page >= totalPages}
              onClick={() => {
                setPage((current) => current + 1);
                window.scrollTo({
                  top: 650,
                  behavior: "smooth",
                });
              }}
            >
              Next →
            </button>
          </div>
        )}
      </section>

      {/* Drama details modal */}
      {selectedDrama && (
        <div
          className="drama-modal-backdrop"
          onClick={closeDrama}
        >
          <div
            className="drama-modal"
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedDrama.title} details`}
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={closeDrama}
              aria-label="Close details"
            >
              ×
            </button>

            {selectedDrama.backdrop && (
              <div
                className="modal-backdrop-image"
                style={{
                  backgroundImage: `url(${selectedDrama.backdrop})`,
                }}
              />
            )}

            <div className="modal-content">
              <p className="section-eyebrow">
                DISCOVER THIS STORY
              </p>

              <h2>{selectedDrama.title}</h2>

              <div className="featured-meta">
                <span>{selectedDrama.year || "—"}</span>
                <span>★ {selectedDrama.rating.toFixed(1)}</span>

                {(selectedDrama.genres ?? []).map((id) => (
                  <span key={id}>
                    {genreNames[id] || "Drama"}
                  </span>
                ))}
              </div>

              <p className="modal-overview">
                {selectedDrama.overview ||
                  "No description available."}
              </p>

              {/* Cast section */}
              <div className="drama-cast-section">
                <div className="drama-cast-heading">
                  <p className="section-eyebrow">
                    THE PEOPLE BEHIND THE STORY
                  </p>

                  <h3>
                    Meet the <span>cast.</span>
                  </h3>
                </div>

                {castLoading ? (
                  <p className="cast-message">
                    Discovering the cast...
                  </p>
                ) : castError ? (
                  <p className="cast-message">{castError}</p>
                ) : cast.length === 0 ? (
                  <p className="cast-message">
                    No cast information available.
                  </p>
                ) : (
                  <div className="drama-cast-grid">
                    {cast.map((actor) => (
                      <Link
                        href={`/people/${actor.id}?source=dramas`}
                        className="drama-cast-card"
                        key={actor.id}
                      >
                        <div className="drama-cast-image">
                          {actor.profile ? (
                            <img
                              src={actor.profile}
                              alt={actor.name}
                              loading="lazy"
                            />
                          ) : (
                            <div className="cast-fallback">
                              {actor.name.charAt(0)}
                            </div>
                          )}
                        </div>

                        <div className="drama-cast-info">
                          <h4>{actor.name}</h4>
                          <p>{actor.character}</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <button
                className="primary-button"
                onClick={() => toggleWatchlist(selectedDrama.id)}
              >
                {savedDramas.includes(selectedDrama.id)
                  ? "✓ Added to My List"
                  : "+ Add to My List"}
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="dramas-footer">
        <a href="/dashboard">
          REELORA<span>.</span>
        </a>
        <p>Discover. Track. Feel. Relive.</p>
      </footer>
    </main>
  );
}
