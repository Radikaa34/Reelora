
"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { onAuthStateChanged, User } from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";

import { auth, db } from "../../lib/firebase";
import "./people.css";
import ReeloraNavbar from "../../components/ReeloraNavbar";

type Person = {
  id: number;
  name: string;
  biography: string;
  birthday: string | null;
  placeOfBirth: string | null;
  profile: string | null;
  knownFor: string;
};

type PersonMovie = {
  id: number;
  title: string;
  originalTitle: string;
  poster: string | null;
  year: string;
  character: string;
  rating: number;
};

type ProfileResponse = {
  person: Person;
  movies?: PersonMovie[];
  dramas?: PersonMovie[];
  source: "movies" | "dramas";
};

type WatchStatus =
  | "Want to Watch"
  | "Currently Watching"
  | "Already Watched";

type SavedTitle = {
  id: string;
  title: string;
  category: string;
  status: WatchStatus;
  tmdbId?: number;
};

const statuses: WatchStatus[] = [
  "Want to Watch",
  "Currently Watching",
  "Already Watched",
];

export default function PersonProfile() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();

  const personId = params.id as string;

  const source =
    searchParams.get("source") === "dramas" ? "dramas" : "movies";

  const titleCategory = source === "dramas" ? "Dramas" : "Movies";
  const titleLabel = source === "dramas" ? "drama" : "movie";

  const returnTo = source === "dramas" ? "/dramas" : "/movies";

  const [person, setPerson] = useState<Person | null>(null);
  const [movies, setMovies] = useState<PersonMovie[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [savedTitles, setSavedTitles] = useState<SavedTitle[]>([]);
  const [savingMovieId, setSavingMovieId] = useState<number | null>(null);
  const [watchlistError, setWatchlistError] = useState("");

  // Return using browser history.
  function handleBack() {
    if (window.history.length > 1) {
      router.back();
    } else {
      router.push(returnTo);
    }
  }

  // Firebase authentication
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);

      if (!currentUser) {
        router.replace("/login");
      }
    });

    return () => unsubscribe();
  }, [router]);

  // Listen to the user's existing Reelora library
  useEffect(() => {
    if (!user) {
      setSavedTitles([]);
      return;
    }

    const titlesRef = collection(db, "users", user.uid, "titles");

    const unsubscribe = onSnapshot(
      titlesRef,
      (snapshot) => {
        const titles: SavedTitle[] = snapshot.docs
          .map((item) => {
            const data = item.data();

            return {
              id: item.id,
              title: data.title || "",
              category: data.category || "",
              status: data.status as WatchStatus,
              tmdbId: data.tmdbId,
            };
          })
          .filter((item) => item.category === titleCategory);

        setSavedTitles(titles);
      },
      (err) => {
        console.error("Watchlist listener error:", err);
        setWatchlistError("Unable to load your library.");
      }
    );

    return () => unsubscribe();
  }, [user, titleCategory]);

  // Load actor profile and credits
  useEffect(() => {
    const controller = new AbortController();

    async function loadProfile() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(
          `/api/people/${personId}?source=${source}`,
          {
            signal: controller.signal,
          }
        );

        if (!response.ok) {
          throw new Error("Unable to load this actor's profile.");
        }

        const data: ProfileResponse = await response.json();

        setPerson(data.person);

        // Select the correct filmography.
        const credits =
          source === "dramas"
            ? data.dramas || []
            : data.movies || [];

        // Remove duplicate TMDB titles.
        const uniqueCredits = Array.from(
          new Map(
            credits.map((movie) => [movie.id, movie])
          ).values()
        );

        setMovies(uniqueCredits);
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

    if (personId) {
      loadProfile();
    }

    return () => controller.abort();
  }, [personId, source]);

  // Find the saved entry corresponding to a title
  function getSavedMovie(movie: PersonMovie) {
    return savedTitles.find(
      (item) =>
        item.tmdbId === movie.id ||
        item.title.trim().toLowerCase() ===
          movie.title.trim().toLowerCase()
    );
  }

  // Add, update, or remove a title from the library
  async function handleStatusChange(
    movie: PersonMovie,
    nextStatus: string
  ) {
    if (!user) {
      router.push("/login");
      return;
    }

    setSavingMovieId(movie.id);
    setWatchlistError("");

    try {
      const existing = getSavedMovie(movie);

      // Remove title from the library
      if (nextStatus === "") {
        if (existing) {
          await deleteDoc(
            doc(db, "users", user.uid, "titles", existing.id)
          );
        }

        return;
      }

      const titlesRef = collection(db, "users", user.uid, "titles");

      // Update existing title status
      if (existing) {
        await updateDoc(
          doc(db, "users", user.uid, "titles", existing.id),
          {
            status: nextStatus,
            tmdbId: movie.id,
          }
        );
      } else {
        // Add new title to the library
        await addDoc(titlesRef, {
          title: movie.title,
          category: titleCategory,
          status: nextStatus,
          tmdbId: movie.id,
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.error("Watchlist update error:", err);
      setWatchlistError("Couldn't update your title. Please try again.");
    } finally {
      setSavingMovieId(null);
    }
  }

  if (loading || authLoading) {
    return (
      <main className="person-page">
        <div className="person-loading">
          <div className="person-loader" />
          <p>Discovering this story...</p>
        </div>
      </main>
    );
  }

  if (!user) return null;

  if (error || !person) {
    return (
      <main className="person-page">
        <div className="person-error">
          <h2>Profile unavailable</h2>
          <p>{error || "We couldn't find this person."}</p>

          <button type="button" onClick={handleBack}>
            Back to {source}
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="person-page">
      <ReeloraNavbar />

      <section className="person-hero">
        <div className="person-hero-image">
          {person.profile ? (
            <img src={person.profile} alt={person.name} />
          ) : (
            <div className="person-image-fallback">
              {person.name.charAt(0)}
            </div>
          )}
        </div>

        <div className="person-details">
          <p className="person-eyebrow">BEHIND THE STORIES</p>

          <h1>{person.name}</h1>

          <p className="person-profession">{person.knownFor}</p>

          {person.birthday && (
            <p className="person-meta">
              <span>Born</span> {person.birthday}
            </p>
          )}

          {person.placeOfBirth && (
            <p className="person-meta">
              <span>Birthplace</span> {person.placeOfBirth}
            </p>
          )}

          {person.biography && (
            <p className="person-biography">{person.biography}</p>
          )}
        </div>
      </section>

      <section className="person-filmography">
        <div className="person-section-heading">
          <div>
            <p className="person-eyebrow">EXPLORE THEIR WORK</p>

            <h2>
              {source === "dramas" ? "Dramas" : "Movies"}{" "}
              <span>and stories.</span>
            </h2>
          </div>

          <p>
            {movies.length} {titleLabel} credits
          </p>
        </div>

        {watchlistError && (
          <p className="person-watchlist-error">{watchlistError}</p>
        )}

        {movies.length === 0 ? (
          <p className="person-empty">
            No {titleLabel} credits are available.
          </p>
        ) : (
          <div className="person-movie-grid">
            {movies.map((movie) => {
              const savedMovie = getSavedMovie(movie);

              return (
                <article
                  className="person-movie-card"
                  key={`${movie.id}-${movie.title}`}
                >
                  {movie.poster ? (
                    <img src={movie.poster} alt={movie.title} />
                  ) : (
                    <div className="person-poster-fallback">
                      REELORA
                    </div>
                  )}

                  <div className="person-movie-info">
                    <h3>{movie.title}</h3>
                    <p>{movie.year}</p>

                    {movie.character && (
                      <p className="person-character">
                        as {movie.character}
                      </p>
                    )}

                    {movie.rating > 0 && (
                      <span>★ {movie.rating.toFixed(1)}</span>
                    )}

                    <select
                      className="person-watch-status"
                      value={savedMovie?.status || ""}
                      disabled={savingMovieId === movie.id}
                      onChange={(event) =>
                        handleStatusChange(movie, event.target.value)
                      }
                      aria-label={`Watch status for ${movie.title}`}
                    >
                      <option value="">+ Add to My List</option>

                      {statuses.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>

                    {savingMovieId === movie.id && (
                      <p className="person-saving">Saving...</p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <footer className="person-footer">
        REELORA<span>.</span>
        <p>Discover. Track. Feel. Relive.</p>
      </footer>
    </main>
  );
}
