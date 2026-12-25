
import { Suspense } from "react";
import PersonProfile from "./PersonProfile";

export default function Page() {
  return (
    <Suspense
      fallback={
        <main
          style={{
            minHeight: "100vh",
            background: "#080711",
            color: "#f8f5ff",
            padding: "40px",
          }}
        >
          Loading actor profile...
        </main>
      }
    >
      <PersonProfile />
    </Suspense>
  );
}
