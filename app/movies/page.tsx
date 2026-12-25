
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { gsap } from "gsap";
import dynamic from "next/dynamic";
import "./movies.css";
import ReeloraNavbar from "../components/ReeloraNavbar";
import Link from "next/link";

const MovieScene = dynamic(() => import("./MovieScene"), {
  ssr: false,
});

type Movie = {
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
  releaseDate?: string | null;
};

type MovieResponse = {
  movies: Movie[];
  page: number;
  totalPages: number;
  totalResults: number;
};

type CastMember = {
  id: number;
  name: string;
  character: string;
  profile: string | null;
  order: number;
};

const categories = [
  { label: "Trending", value: "trending" },
  { label: "Popular", value: "popular" },
  { label: "Top Rated", value: "topRated" },
  { label: "Now Playing", value: "nowPlaying" },
  { label: "Upcoming", value: "upcoming" },
];

const moods = [
  { label: "Action", genre: "28", emoji: "⚡", tone: "action" },
  { label: "Romance", genre: "10749", emoji: "♡", tone: "romance" },
  { label: "Comedy", genre: "35", emoji: "☀", tone: "comedy" },
  { label: "Thriller", genre: "53", emoji: "◈", tone: "thriller" },
  { label: "Fantasy", genre: "14", emoji: "✧", tone: "fantasy" },
  { label: "Horror", genre: "27", emoji: "☾", tone: "horror" },
];

const genreNames: Record<number, string> = {
  28: "Action",
  12: "Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  10751: "Family",
  14: "Fantasy",
  36: "History",
  27: "Horror",
  10402: "Music",
  9648: "Mystery",
  10749: "Romance",
  878: "Science Fiction",
  10770: "TV Movie",
  53: "Thriller",
  10752: "War",
  37: "Western",
};

export default function MoviesPage() {
  const [movies, setMovies] = useState<Movie[]>([]);
  const [category, setCategory] = useState("trending");
  const [search, setSearch] = useState("");
  const [activeGenre, setActiveGenre] = useState("");
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [savedMovies, setSavedMovies] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [featuredIndex, setFeaturedIndex] = useState(0);

  // Movie cast
  const [cast, setCast] = useState<CastMember[]>([]);
  const [castLoading, setCastLoading] = useState(false);
  const [castError, setCastError] = useState("");

  const heroRef = useRef<HTMLElement | null>(null);

  // Open a movie and add its ID to browser history.
  function openMovie(movie: Movie) {
    const url = new URL(window.location.href);
    url.searchParams.set("movie", String(movie.id));

    window.history.pushState(
      { reeloraModal: "movie" },
      "",
      `${url.pathname}${url.search}${url.hash}`
    );

    setSelectedMovie(movie);
  }

  // Close the movie modal and remove its URL parameter.
  function closeMovie() {
    const url = new URL(window.location.href);
    url.searchParams.delete("movie");

    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`
    );

    setSelectedMovie(null);
  }

  // Restore the selected movie when returning with browser Back.
  useEffect(() => {
    function restoreMovie() {
      const movieId = Number(
        new URLSearchParams(window.location.search).get("movie")
      );

      if (!movieId) {
        setSelectedMovie(null);
        return;
      }

      const movie = movies.find((item) => item.id === movieId);

      if (movie) {
        setSelectedMovie(movie);
      }
    }

    restoreMovie();

    window.addEventListener("popstate", restoreMovie);

    return () => {
      window.removeEventListener("popstate", restoreMovie);
    };
  }, [movies]);

  // Fetch movies
  useEffect(() => {
    const controller = new AbortController();

    async function fetchMovies() {
      setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams({
          category,
          page: String(page),
        });

        if (search.trim()) params.set("search", search.trim());
        if (activeGenre) params.set("genre", activeGenre);

        const response = await fetch(`/api/movies?${params.toString()}`, {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Unable to load movies. Please try again.");
        }

        const data: MovieResponse = await response.json();

        setMovies(data.movies || []);
        setTotalPages(data.totalPages || 1);
        setFeaturedIndex(0);
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    const timeout = window.setTimeout(fetchMovies, search ? 400 : 0);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [category, search, activeGenre, page]);

  // Fetch cast whenever a movie is selected
  useEffect(() => {
    const movieId = selectedMovie?.id;

    if (!movieId) {
      setCast([]);
      setCastError("");
      setCastLoading(false);
      return;
    }

    const controller = new AbortController();

    async function fetchCast() {
      setCastLoading(true);
      setCastError("");
      setCast([]);

      try {
        const response = await fetch(
          `/api/movies/${movieId}/credits`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error("Unable to load the cast.");
        }

        const data = await response.json();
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
  }, [selectedMovie?.id]);

  // Reveal the hero content after the curtain animation
  useEffect(() => {
    if (!movies.length || !heroRef.current) return;

    const hero = heroRef.current;

    const context = gsap.context(() => {
      const timeline = gsap.timeline();

      timeline
        .set(".hero-content > *", { opacity: 0, y: 22 })
        .to(".curtain-left", {
          xPercent: -101,
          duration: 1.2,
          ease: "power4.inOut",
        })
        .to(
          ".curtain-right",
          {
            xPercent: 101,
            duration: 1.2,
            ease: "power4.inOut",
          },
          "<"
        )
        .to(
          ".hero-content > *",
          {
            opacity: 1,
            y: 0,
            duration: 0.65,
            stagger: 0.1,
            ease: "power3.out",
          },
          "-=0.4"
        );
    }, hero);

    return () => context.revert();
  }, [movies.length, movies[0]?.id]);

  // Animate movie cards
  useEffect(() => {
    if (loading || !movies.length) return;

    const cards = gsap.utils.toArray<HTMLElement>(".movie-card");

    gsap.fromTo(
      cards,
      { opacity: 0, y: 20 },
      {
        opacity: 1,
        y: 0,
        duration: 0.5,
        stagger: 0.045,
        ease: "power2.out",
        clearProps: "all",
      }
    );
  }, [movies, loading]);

  const featuredMovie = movies[featuredIndex] || movies[0];
  const displayedMovies = useMemo(() => movies, [movies]);

  function changeCategory(value: string) {
    setCategory(value);
    setPage(1);
    setActiveGenre("");
  }

  function changeGenre(value: string) {
    setActiveGenre((current) => (current === value ? "" : value));
    setPage(1);
  }

  function toggleWatchlist(movieId: number) {
    setSavedMovies((current) =>
      current.includes(movieId)
        ? current.filter((id) => id !== movieId)
        : [...current, movieId]
    );
  }

  function changeFeatured(direction: number) {
    setFeaturedIndex((current) => {
      const next = current + direction;

      if (next < 0) return movies.length - 1;
      if (next >= movies.length) return 0;

      return next;
    });
  }

  return (
    <main className="movies-page">
      <ReeloraNavbar />

      <section className="movies-hero" ref={heroRef}>
        {featuredMovie?.backdrop && (
          <div className="movie-hero-3d">
            <MovieScene image={featuredMovie.backdrop} />
          </div>
        )}

        <div className="hero-shade" />
        <div className="curtain curtain-left" />
        <div className="curtain curtain-right" />

        <div className="hero-content">
          <p className="hero-eyebrow">
            <span className="eyebrow-line" />
            THE REELORA COLLECTION
          </p>

          <p className="hero-kicker">YOUR NEXT STORY STARTS HERE</p>

          <h1>
            Discover
            <br />
            <span>the extraordinary.</span>
          </h1>

          {featuredMovie ? (
            <div className="featured-information">
              <h2>{featuredMovie.title}</h2>

              <div className="featured-meta">
                <span>{featuredMovie.year}</span>
                <span className="meta-dot">•</span>
                <span>★ {featuredMovie.rating.toFixed(1)}</span>

                {featuredMovie.genres.slice(0, 2).map((id) => (
                  <span key={id} className="hero-genre">
                    {genreNames[id] || "Movie"}
                  </span>
                ))}
              </div>

              <p className="featured-description">
                {featuredMovie.overview ||
                  "A story waiting to be discovered."}
              </p>

              <div className="hero-actions">
                <button
                  className="primary-button"
                  onClick={() => openMovie(featuredMovie)}
                >
                  <span>▶</span> Explore movie
                </button>

                <button
                  className="secondary-button"
                  onClick={() => toggleWatchlist(featuredMovie.id)}
                >
                  {savedMovies.includes(featuredMovie.id)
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

        {movies.length > 1 && (
          <div className="hero-controls">
            <button
              onClick={() => changeFeatured(-1)}
              aria-label="Previous featured movie"
            >
              ‹
            </button>

            <span>
              {featuredIndex + 1} / {movies.length}
            </span>

            <button
              onClick={() => changeFeatured(1)}
              aria-label="Next featured movie"
            >
              ›
            </button>
          </div>
        )}

        <div className="hero-bottom-label">DISCOVER. FEEL. RELIVE.</div>
      </section>

      <section className="movies-discovery">
        <div className="section-heading">
          <div>
            <p className="section-eyebrow">A WORLD OF STORIES</p>
            <h2>
              Find your next <span>favorite.</span>
            </h2>
          </div>

          <p className="section-side-note">
            One story can change your entire evening.
          </p>
        </div>

        <div className="movie-search">
          <span className="search-symbol">⌕</span>

          <input
            type="search"
            placeholder="Search for a movie, a story, a feeling..."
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
            <p className="section-eyebrow">CURATED FOR YOUR SCREEN</p>

            <h2>
              {search
                ? "Search results"
                : activeGenre
                  ? `${moods.find((m) => m.genre === activeGenre)?.label} movies`
                  : "Explore movies"}
            </h2>
          </div>
        </div>

        <div className="movie-tabs">
          {categories.map((item) => (
            <button
              key={item.value}
              className={category === item.value ? "tab-active" : ""}
              onClick={() => changeCategory(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="movies-loading">
            <div className="loading-orbit" />
            <p>Preparing your next story...</p>
          </div>
        ) : error ? (
          <div className="movies-message">
            <p>{error}</p>
            <button onClick={() => setPage(1)}>Try again</button>
          </div>
        ) : displayedMovies.length === 0 ? (
          <div className="movies-message">
            <h3>No movies found</h3>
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
          <div className="movie-grid">
            {displayedMovies.map((movie) => (
              <article className="movie-card" key={movie.id}>
                <button
                  className="movie-poster-button"
                  onClick={() => openMovie(movie)}
                  aria-label={`View ${movie.title} details`}
                >
                  <div className="movie-poster">
                    {movie.poster ? (
                      <img
                        src={movie.poster}
                        alt={movie.title}
                        loading="lazy"
                      />
                    ) : (
                      <div className="poster-fallback">REELORA</div>
                    )}

                    <div className="poster-overlay">
                      <span className="poster-play">▶</span>
                      <span>VIEW DETAILS</span>
                    </div>

                    <span className="poster-rating">
                      ★ {movie.rating.toFixed(1)}
                    </span>
                  </div>
                </button>

                <div className="movie-card-info">
                  <div>
                    <h3>{movie.title}</h3>
                    <p>{movie.year}</p>
                  </div>

                  <button
                    className={`save-movie ${
                      savedMovies.includes(movie.id) ? "saved" : ""
                    }`}
                    onClick={() => toggleWatchlist(movie.id)}
                    aria-label={
                      savedMovies.includes(movie.id)
                        ? "Remove from My List"
                        : "Add to My List"
                    }
                  >
                    {savedMovies.includes(movie.id) ? "✓" : "+"}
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
                window.scrollTo({ top: 650, behavior: "smooth" });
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
                window.scrollTo({ top: 650, behavior: "smooth" });
              }}
            >
              Next →
            </button>
          </div>
        )}
      </section>

      {/* Movie details modal */}
      {selectedMovie && (
        <div
          className="movie-modal-backdrop"
          onClick={closeMovie}
        >
          <div
            className="movie-modal"
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedMovie.title} details`}
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={closeMovie}
              aria-label="Close details"
            >
              ×
            </button>

            {selectedMovie.backdrop && (
              <div
                className="modal-backdrop-image"
                style={{
                  backgroundImage: `url(${selectedMovie.backdrop})`,
                }}
              />
            )}

            <div className="modal-content">
              <p className="section-eyebrow">DISCOVER THIS STORY</p>

              <h2>{selectedMovie.title}</h2>

              <div className="featured-meta">
                <span>{selectedMovie.year}</span>
                <span>★ {selectedMovie.rating.toFixed(1)}</span>

                {selectedMovie.genres.map((id) => (
                  <span key={id}>{genreNames[id] || "Movie"}</span>
                ))}
              </div>

              <p className="modal-overview">
                {selectedMovie.overview || "No description available."}
              </p>

              {/* Movie cast */}
              <section className="movie-cast-section">
                <div className="movie-cast-heading">
                  <div>
                    <p className="section-eyebrow">
                      THE PEOPLE BEHIND THE STORY
                    </p>
                    <h3>Meet the cast</h3>
                  </div>

                  <span>{cast.length} cast members</span>
                </div>

                {castLoading ? (
                  <p className="cast-message">
                    Discovering the cast...
                  </p>
                ) : castError ? (
                  <p className="cast-message">{castError}</p>
                ) : cast.length === 0 ? (
                  <p className="cast-message">
                    Cast information isn't available.
                  </p>
                ) : (
                  <div className="movie-cast-grid">
                    {cast.map((person) => (
                      <Link
                        href={`/people/${person.id}?source=movies`}
                        className="movie-cast-card"
                        key={person.id}
                      >
                        {person.profile ? (
                          <img
                            src={person.profile}
                            alt={person.name}
                            loading="lazy"
                          />
                        ) : (
                          <div className="cast-avatar-fallback">
                            {person.name.charAt(0)}
                          </div>
                        )}

                        <div className="movie-cast-info">
                          <h4>{person.name}</h4>
                          <p>{person.character || "Cast member"}</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </section>

              <button
                className="primary-button"
                onClick={() => toggleWatchlist(selectedMovie.id)}
              >
                {savedMovies.includes(selectedMovie.id)
                  ? "✓ Added to My List"
                  : "+ Add to My List"}
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="movies-footer">
        <a href="/dashboard">
          REELORA<span>.</span>
        </a>
        <p>Discover. Track. Feel. Relive.</p>
      </footer>
    </main>
  );
}
