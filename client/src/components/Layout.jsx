import { Link } from "react-router-dom";
import { useAuth } from "../context/auth";
import ThemeToggle from "./ThemeToggle";

export default function Layout({ children }) {
  const { isAuthed, logout } = useAuth();
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header>
        <div className="bounds mast">
          <Link className="brand" to="/">
            <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
              <path
                d="M2 11 28 3v26L2 37zm6 0 26-5v26L8 37zm6 0h24v26H14z"
                fill="currentColor"
                stroke="var(--paper)"
                strokeWidth="2"
              />
            </svg>
            Paper <i>Trail</i>
          </Link>
          <nav aria-label="Main">
            {isAuthed ? (
              <>
                <Link to="/drafts">Drafts</Link>
                <Link to="/new">Write a post</Link>
                <button className="quiet" onClick={logout}>
                  Log out
                </button>
              </>
            ) : (
              <Link to="/login">Log in</Link>
            )}
            <ThemeToggle />
          </nav>
        </div>
      </header>
      <main className="bounds" tabIndex={-1} id="main">
        {children}
      </main>
      <footer className="bounds">
        <span>Paper Trail</span> <span>Notes on software engineering</span>
      </footer>
    </>
  );
}
