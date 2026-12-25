
import Link from "next/link";
import styles from "./ReeloraNavbar.module.css";

type Props = {
  active?: string;
};

const links = [
  { label: "Home", href: "/dashboard", key: "home" },
  { label: "Anime", href: "/anime", key: "anime" },
  { label: "Movies", href: "/movies", key: "movies" },
  { label: "Dramas", href: "/dramas", key: "dramas" },
  { label: "Web Series", href: "/series", key: "series" },
  { label: "Comics", href: "/comics", key: "comics" },
];

export default function ReeloraNavbar({ active = "" }: Props) {
  return (
    <header className={styles.header}>
      <nav className={styles.navbar}>
        <Link href="/dashboard" className={styles.logo}>
          REELORA
        </Link>

        <div className={styles.links}>
          {links.map((link) => (
            <Link
              key={link.key}
              href={link.href}
              className={`${styles.link} ${
                active === link.key ? styles.active : ""
              }`}
              aria-current={active === link.key ? "page" : undefined}
            >
              {link.label}
            </Link>
          ))}
        </div>

        <Link
          href="/profile"
          className={styles.profile}
          aria-label="Profile"
        >
          R
        </Link>
      </nav>
    </header>
  );
}
