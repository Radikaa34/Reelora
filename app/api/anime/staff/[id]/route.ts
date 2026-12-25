
import { NextRequest, NextResponse } from "next/server";

const ANILIST_URL = "https://graphql.anilist.co";

const STAFF_PROFILE_QUERY = `
  query StaffProfile($id: Int!, $page: Int!, $perPage: Int!) {
    Staff(id: $id) {
      id
      name {
        full
        native
      }
      image {
        large
      }
      description(asHtml: false)
      siteUrl
      staffMedia(
        page: $page
        perPage: $perPage
        sort: POPULARITY_DESC
      ) {
        pageInfo {
          currentPage
          hasNextPage
        }
        edges {
          staffRole
          node {
            id
            type
            title {
              romaji
              english
              native
            }
            coverImage {
              extraLarge
              large
            }
            format
            seasonYear
            averageScore
            siteUrl
          }
        }
      }
    }
  }
`;

function isWritingRole(role: string) {
  const value = role.toLowerCase();

  return (
    value.includes("story") ||
    value.includes("script") ||
    value.includes("screenplay") ||
    value.includes("scenario") ||
    value.includes("series composition") ||
    value.includes("written by") ||
    value.includes("original creator")
  );
}

export async function GET(request: NextRequest) {
  try {
    const { pathname, searchParams } = new URL(request.url);
    const segments = pathname.split("/").filter(Boolean);
    const id = Number(segments[segments.length - 1]);

    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const perPage = 24;

    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json(
        { message: "Invalid writer ID." },
        { status: 400 },
      );
    }

    const response = await fetch(ANILIST_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        query: STAFF_PROFILE_QUERY,
        variables: {
          id,
          page,
          perPage,
        },
      }),
      next: { revalidate: 3600 },
    });

    if (!response.ok) {
      return NextResponse.json(
        { message: "Could not retrieve writer profile." },
        { status: 502 },
      );
    }

    const payload = await response.json();

    if (payload.errors?.length) {
      console.error("AniList writer profile errors:", payload.errors);

      return NextResponse.json(
        { message: "Could not retrieve writer profile." },
        { status: 502 },
      );
    }

    const staff = payload.data?.Staff;

    if (!staff) {
      return NextResponse.json(
        { message: "Writer not found." },
        { status: 404 },
      );
    }

    const edges = staff.staffMedia?.edges ?? [];

    const anime = edges
      .filter(
        (edge: {
          staffRole?: string;
          node?: { type?: string };
        }) =>
          edge.node?.type === "ANIME" &&
          edge.staffRole &&
          isWritingRole(edge.staffRole),
      )
      .map(
        (edge: {
          staffRole: string;
          node: {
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
          };
        }) => ({
          id: edge.node.id,
          title: edge.node.title,
          coverImage: edge.node.coverImage,
          format: edge.node.format,
          seasonYear: edge.node.seasonYear,
          averageScore: edge.node.averageScore,
          siteUrl: edge.node.siteUrl,
          role: edge.staffRole,
        }),
      );

    return NextResponse.json(
      {
        writer: {
          id: staff.id,
          name: staff.name?.full ?? "Unknown",
          nativeName: staff.name?.native ?? null,
          image: staff.image?.large ?? null,
          description: staff.description ?? "",
          siteUrl: staff.siteUrl ?? null,
        },
        anime,
        pageInfo: staff.staffMedia?.pageInfo ?? {
          currentPage: page,
          hasNextPage: false,
        },
      },
      {
        headers: {
          "Cache-Control":
            "public, s-maxage=3600, stale-while-revalidate=7200",
        },
      },
    );
  } catch (error) {
    console.error("Writer profile request failed:", error);

    return NextResponse.json(
      { message: "Writer profile is temporarily unavailable." },
      { status: 500 },
    );
  }
}
