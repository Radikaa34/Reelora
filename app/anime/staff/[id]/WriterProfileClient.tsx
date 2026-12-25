
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import ReeloraNavbar from "../../../components/ReeloraNavbar";
import styles from "./staff.module.css";


type Writer = {
  id: number;
  name: string;
  nativeName: string | null;
  image: string | null;
  description: string;
  siteUrl: string | null;
};

type AnimeCredit = {
  id: number;
  title: {
    romaji?: string | null;
    english?: string | null;
    native?: string | null;
  };
  coverImage?: {
    extraLarge?: string | null;
    large?: string | null;
  };
  format?: string | null;
  seasonYear?: number | null;
  averageScore?: number | null;
  siteUrl?: string | null;
  role: string;
};

type ProfileResponse = {
  writer: Writer;
  anime: AnimeCredit[];
  pageInfo: {
    currentPage: number;
    hasNextPage: boolean;
  };
};

function cleanDescription(value: string) {
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

function animeTitle(anime: AnimeCredit) {
  return (
    anime.title.english ||
    anime.title.romaji ||
    anime.title.native ||
    "Untitled Anime"
  );
}

type WriterProfileClientProps = {
  writerId: string;
};

export default function WriterProfileClient({
  writerId,
}: WriterProfileClientProps) {

  const [profile, setProfile] = useState<Writer | null>(null);
  const [anime, setAnime] = useState<AnimeCredit[]>([]);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const fetchProfile = useCallback(
    async (pageNumber: number, append = false) => {
      if (!writerId) return;

      try {
        if (append) {
          setLoadingMore(true);
        } else {
          setLoading(true);
          setError("");
        }

        const response = await fetch(
          `/api/anime/staff/${writerId}?page=${pageNumber}`,
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.message || "Unable to load this writer profile.",
          );
        }

        const result = data as ProfileResponse;

        setProfile(result.writer);
        setAnime((current) =>
          append ? [...current, ...result.anime] : result.anime,
        );
        setHasNextPage(result.pageInfo.hasNextPage);
        setPage(pageNumber);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong.",
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [writerId],
  );

  useEffect(() => {
    setProfile(null);
    setAnime([]);
    setPage(1);
    fetchProfile(1);
  }, [fetchProfile]);

  return (
    <main className={styles.page}>
      <ReeloraNavbar />

      <div className={styles.container}>
        <Link href="/anime" className={styles.backLink}>
          <span aria-hidden="true">←</span> Back to Anime
        </Link>

        {loading && !profile && (
          <div className={styles.message}>
            <span className={styles.loader} />
            <p>Discovering the creator...</p>
          </div>
        )}

        {error && !profile && (
          <div className={styles.message}>
            <p>{error}</p>
            <button
              className={styles.retryButton}
              onClick={() => fetchProfile(1)}
            >
              Try again
            </button>
          </div>
        )}

        {profile && (
          <>
            <section className={styles.hero}>
              <div className={styles.portraitWrap}>
                {profile.image ? (
                  <img
                    src={profile.image}
                    alt={profile.name}
                    className={styles.portrait}
                  />
                ) : (
                  <div className={styles.portraitFallback}>
                    {profile.name.charAt(0)}
                  </div>
                )}
              </div>

              <div className={styles.profileInfo}>
                <span className={styles.eyebrow}>
                  REELORA CREATOR PROFILE
                </span>

                <h1>{profile.name}</h1>

                {profile.nativeName &&
                  profile.nativeName !== profile.name && (
                    <p className={styles.nativeName}>
                      {profile.nativeName}
                    </p>
                  )}

                <p className={styles.bio}>
                  {cleanDescription(profile.description) ||
                    "No biography is available for this creator yet."}
                </p>

                {profile.siteUrl && (
                  <a
                    href={profile.siteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={styles.externalLink}
                  >
                    View AniList profile ↗
                  </a>
                )}
              </div>
            </section>

            <section className={styles.worksSection}>
              <div className={styles.sectionHeading}>
                <div>
                  <span className={styles.eyebrow}>THE CREATIVE WORK</span>
                  <h2>Written Works</h2>
                  <p>
                    Anime projects credited to {profile.name} in writing
                    roles.
                  </p>
                </div>

                <span className={styles.workCount}>
                  {anime.length} titles loaded
                </span>
              </div>

              {anime.length > 0 ? (
                <div className={styles.animeGrid}>
                  {anime.map((item) => (
                    <article
                      key={`${item.id}-${item.role}`}
                      className={styles.animeCard}
                    >
                      <a
                        href={
                          item.siteUrl ||
                          `https://anilist.co/anime/${item.id}`
                        }
                        target="_blank"
                        rel="noreferrer"
                        className={styles.coverLink}
                        aria-label={`View ${animeTitle(item)} on AniList`}
                      >
                        {item.coverImage?.extraLarge ||
                        item.coverImage?.large ? (
                          <img
                            src={
                              item.coverImage.extraLarge ||
                              item.coverImage.large ||
                              ""
                            }
                            alt={animeTitle(item)}
                            className={styles.cover}
                            loading="lazy"
                          />
                        ) : (
                          <div className={styles.coverFallback}>
                            No artwork
                          </div>
                        )}

                        <span className={styles.score}>
                          {item.averageScore
                            ? `${item.averageScore}%`
                            : "N/A"}
                        </span>
                      </a>

                      <div className={styles.cardInfo}>
                        <h3>{animeTitle(item)}</h3>

                        <p className={styles.cardMeta}>
                          {item.format || "Anime"}
                          {item.seasonYear
                            ? ` · ${item.seasonYear}`
                            : ""}
                        </p>

                        <span className={styles.role}>
                          {item.role}
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className={styles.emptyState}>
                  No anime writing credits were found for this creator.
                </div>
              )}

              {hasNextPage && (
                <div className={styles.loadMoreWrap}>
                  <button
                    className={styles.loadMore}
                    disabled={loadingMore}
                    onClick={() => fetchProfile(page + 1, true)}
                  >
                    {loadingMore ? "Loading..." : "Load More Works"}
                  </button>
                </div>
              )}

              {error && anime.length > 0 && (
                <p className={styles.inlineError}>{error}</p>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
