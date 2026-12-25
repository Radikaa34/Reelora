
import { NextRequest, NextResponse } from "next/server";

const BASE_URL = "https://api.themoviedb.org/3";
const IMAGE_BASE = "https://image.tmdb.org/t/p";

const DRAMA_GENRE = 18;
const ANIMATION_GENRE = 16;
const PAGE_SIZE = 20;
const MAX_PAGE = 500;
const MAX_TITLE_PAGES_FOR_ALL = 5;

type TMDBShow = {
  id: number;
  name?: string;
  original_name?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  first_air_date?: string;
  vote_average?: number;
  vote_count?: number;
  overview?: string;
  original_language?: string;
  origin_country?: string[];
  genre_ids?: number[];
  popularity?: number;
};

type TMDBPerson = {
  id: number;
  name: string;
  popularity?: number;
};

type TMDBResponse<T> = {
  page?: number;
  results?: T[];
  total_pages?: number;
  total_results?: number;
};

type TMDBCreditsResponse = {
  cast?: TMDBShow[];
};

function getDate(offset = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date.toISOString().slice(0, 10);
}

function normalizeShow(show: TMDBShow) {
  return {
    id: show.id,
    title: show.name || show.original_name || "Untitled drama",
    originalTitle: show.original_name || show.name || "Untitled drama",
    poster: show.poster_path
      ? `${IMAGE_BASE}/w500${show.poster_path}`
      : null,
    backdrop: show.backdrop_path
      ? `${IMAGE_BASE}/w1280${show.backdrop_path}`
      : null,
    year: show.first_air_date
      ? show.first_air_date.slice(0, 4)
      : "N/A",
    releaseDate: show.first_air_date || "",
    rating: Number(show.vote_average || 0),
    voteCount: Number(show.vote_count || 0),
    overview: show.overview || "",
    language: show.original_language || "unknown",
    countries: show.origin_country || [],
    genres: show.genre_ids || [],
    popularity: Number(show.popularity || 0),
  };
}

function isDrama(show: TMDBShow) {
  return (
    show.genre_ids?.includes(DRAMA_GENRE) === true &&
    show.genre_ids?.includes(ANIMATION_GENRE) !== true
  );
}

function applyGenreFilter(shows: TMDBShow[], genre: string) {
  return shows.filter((show) => {
    if (!isDrama(show)) return false;

    if (!genre || Number(genre) === DRAMA_GENRE) {
      return true;
    }

    return show.genre_ids?.includes(Number(genre)) === true;
  });
}

function uniqueShows(shows: TMDBShow[]) {
  return Array.from(
    new Map(shows.map((show) => [show.id, show])).values()
  );
}

async function fetchTMDB<T>(
  endpoint: string,
  apiKey: string,
  params: Record<string, string> = {}
): Promise<T> {
  const url = new URL(`${BASE_URL}${endpoint}`);

  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("language", "en-US");

  Object.entries(params).forEach(([key, value]) => {
    if (value !== "") {
      url.searchParams.set(key, value);
    }
  });

  const response = await fetch(url.toString(), {
    next: { revalidate: 1800 },
  });

  if (!response.ok) {
    const details = await response.text();
    console.error(`TMDB ${endpoint}:`, response.status, details);
    throw new Error(`TMDB request failed: ${endpoint}`);
  }

  return response.json();
}

function buildDiscoverParams(
  category: string,
  page: number,
  genre: string
): Record<string, string> {
  const genres = [String(DRAMA_GENRE)];

  if (genre && Number(genre) !== DRAMA_GENRE) {
    genres.push(genre);
  }

  const params: Record<string, string> = {
    page: String(page),
    with_genres: genres.join(","),
    without_genres: String(ANIMATION_GENRE),
    sort_by: "popularity.desc",
    include_null_first_air_dates: "false",
    "vote_count.gte": "5",
  };

  switch (category) {
    case "popular":
      params.sort_by = "popularity.desc";
      break;

    case "topRated":
      params.sort_by = "vote_average.desc";
      params["vote_count.gte"] = "50";
      params["vote_average.gte"] = "6";
      break;

    case "newReleases":
      params.sort_by = "first_air_date.desc";
      params["first_air_date.gte"] = getDate(-180);
      params["first_air_date.lte"] = getDate();
      break;

    case "upcoming":
      params.sort_by = "first_air_date.asc";
      params["first_air_date.gte"] = getDate(1);
      break;
  }

  return params;
}

async function searchTitles(
  search: string,
  apiKey: string,
  page: number
) {
  const data = await fetchTMDB<TMDBResponse<TMDBShow>>(
    "/search/tv",
    apiKey,
    {
      query: search,
      page: String(page),
      include_adult: "false",
    }
  );

  return {
    shows: data.results || [],
    totalPages: Math.min(data.total_pages || 1, MAX_PAGE),
    totalResults: data.total_results || 0,
  };
}

async function searchTitlesForAll(
  search: string,
  apiKey: string
) {
  const firstPage = await searchTitles(search, apiKey, 1);

  const pagesToFetch = Math.min(
    firstPage.totalPages,
    MAX_TITLE_PAGES_FOR_ALL
  );

  const remainingPages = await Promise.all(
    Array.from({ length: Math.max(0, pagesToFetch - 1) }, (_, index) =>
      searchTitles(search, apiKey, index + 2)
    )
  );

  return [
    ...firstPage.shows,
    ...remainingPages.flatMap((result) => result.shows),
  ];
}

async function searchByCast(search: string, apiKey: string) {
  const people = await fetchTMDB<TMDBResponse<TMDBPerson>>(
    "/search/person",
    apiKey,
    {
      query: search,
      page: "1",
      include_adult: "false",
    }
  );

  const matchingPeople = (people.results || []).slice(0, 5);

  const creditResponses = await Promise.all(
    matchingPeople.map((person) =>
      fetchTMDB<TMDBCreditsResponse>(
        `/person/${person.id}/tv_credits`,
        apiKey
      )
    )
  );

  return creditResponses.flatMap((credits) => credits.cast || []);
}

function sortByPopularity(shows: TMDBShow[]) {
  return shows.sort(
    (a, b) => (b.popularity || 0) - (a.popularity || 0)
  );
}

export async function GET(request: NextRequest) {
  const apiKey = process.env.TMDB_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      { error: "TMDB_API_KEY is missing." },
      { status: 500 }
    );
  }

  const query = request.nextUrl.searchParams;

  const category = query.get("category") || "trending";
  const search = query.get("search")?.trim() || "";
  const searchType = query.get("searchType") || "all";
  const genre = query.get("genre") || "";

  const page = Math.min(
    MAX_PAGE,
    Math.max(1, Number(query.get("page") || 1) || 1)
  );

  const validCategories = [
    "trending",
    "popular",
    "topRated",
    "onTheAir",
    "airingToday",
    "newReleases",
    "upcoming",
  ];

  if (!validCategories.includes(category)) {
    return NextResponse.json(
      { error: "Invalid drama category." },
      { status: 400 }
    );
  }

  if (!["all", "title", "cast"].includes(searchType)) {
    return NextResponse.json(
      { error: "Invalid search type." },
      { status: 400 }
    );
  }

  if (genre && !/^\d+$/.test(genre)) {
    return NextResponse.json(
      { error: "Invalid genre ID." },
      { status: 400 }
    );
  }

  try {
    let shows: TMDBShow[] = [];
    let totalPages = 1;
    let totalResults = 0;

    if (search) {
      let collectedShows: TMDBShow[] = [];

      if (searchType === "title") {
        const titleResults = await searchTitles(search, apiKey, page);

        collectedShows = titleResults.shows;
        totalPages = titleResults.totalPages;
        totalResults = titleResults.totalResults;
      } else if (searchType === "cast") {
        collectedShows = await searchByCast(search, apiKey);
      } else {
        const [titleResults, castResults] = await Promise.all([
          searchTitlesForAll(search, apiKey),
          searchByCast(search, apiKey),
        ]);

        collectedShows = [...titleResults, ...castResults];
      }

      shows = sortByPopularity(
        uniqueShows(applyGenreFilter(collectedShows, genre))
      );

      if (searchType !== "title") {
        totalResults = shows.length;
        totalPages = Math.max(
          1,
          Math.ceil(totalResults / PAGE_SIZE)
        );

        shows = shows.slice(
          (page - 1) * PAGE_SIZE,
          page * PAGE_SIZE
        );
      } else {
        // Search pagination is based on TMDB's title-search pages.
        // Genre filtering can make individual pages shorter.
      }
    } else {
      let endpoint = "/discover/tv";
      let params: Record<string, string>;

      switch (category) {
        case "trending":
          endpoint = "/trending/tv/week";
          params = { page: String(page) };
          break;

        case "onTheAir":
          endpoint = "/tv/on_the_air";
          params = { page: String(page) };
          break;

        case "airingToday":
          endpoint = "/tv/airing_today";
          params = { page: String(page) };
          break;

        default:
          params = buildDiscoverParams(category, page, genre);
          break;
      }

      const data = await fetchTMDB<TMDBResponse<TMDBShow>>(
        endpoint,
        apiKey,
        params
      );

      shows = applyGenreFilter(data.results || [], genre);

      if (category === "topRated") {
        shows.sort(
          (a, b) => (b.vote_average || 0) - (a.vote_average || 0)
        );
      } else if (
        category === "newReleases" ||
        category === "upcoming"
      ) {
        shows.sort((a, b) =>
          category === "upcoming"
            ? (a.first_air_date || "").localeCompare(
                b.first_air_date || ""
              )
            : (b.first_air_date || "").localeCompare(
                a.first_air_date || ""
              )
        );
      } else {
        sortByPopularity(shows);
      }

      totalPages = Math.min(data.total_pages || 1, MAX_PAGE);
      totalResults = data.total_results || shows.length;
    }

    return NextResponse.json({
      dramas: shows.map(normalizeShow),
      page,
      totalPages,
      totalResults,
      category,
      searchType: search ? searchType : null,
      filters: {
        genre: genre || "drama",
        search: search || null,
      },
    });
  } catch (error) {
    console.error("Reelora Dramas API:", error);

    return NextResponse.json(
      {
        error: "Unable to fetch dramas from TMDB.",
        dramas: [],
      },
      { status: 500 }
    );
  }
}
