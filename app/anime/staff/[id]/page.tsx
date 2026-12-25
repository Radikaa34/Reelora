import { Suspense } from "react";
import WriterProfileClient from "./WriterProfileClient";

export default function WriterProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div style={{ color: "#c5a5f4", padding: "40px" }}>
          Loading writer profile...
        </div>
      }
    >
      <WriterProfileLoader params={params} />
    </Suspense>
  );
}

async function WriterProfileLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return <WriterProfileClient writerId={id} />;
}