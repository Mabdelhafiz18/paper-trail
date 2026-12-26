import { Component, lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import EmptyState from "./components/EmptyState";
import Layout from "./components/Layout";
import { useAuth } from "./context/auth";
import Home from "./pages/Home";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";

const Post = lazy(() => import("./pages/Post"));
const Editor = lazy(() => import("./pages/Editor"));

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <EmptyState
          title="Something went wrong"
          message="Reload the page or return to the article index."
          retry={() => this.setState({ error: null })}
        />
      );
    }
    return this.props.children;
  }
}

function RequireAuth({ children }) {
  const { isAuthed } = useAuth();
  const { pathname } = useLocation();
  return isAuthed ? (
    children
  ) : (
    <Navigate to="/login" state={{ from: pathname }} replace />
  );
}

export default function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    const page = pathname.split("/")[1];
    const name = {
      new: "Write a post",
      edit: "Edit post",
      login: "Admin login",
      drafts: "Drafts",
      posts: "Article",
      tags: "Topics",
    }[page];
    document.title = name
      ? name + " · Paper Trail"
      : "Paper Trail — Engineering notes";
    document.getElementById("main")?.focus();
  }, [pathname]);

  return (
    <Layout>
      <ErrorBoundary key={pathname}>
        <Suspense fallback={<p role="status">Loading…</p>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/tags/:tag" element={<Home />} />
            <Route path="/posts/:slug" element={<Post key={pathname} />} />
            <Route path="/login" element={<Login />} />
            <Route
              path="/new"
              element={
                <RequireAuth>
                  <Editor key={pathname} />
                </RequireAuth>
              }
            />
            <Route
              path="/edit/:id"
              element={
                <RequireAuth>
                  <Editor key={pathname} />
                </RequireAuth>
              }
            />
            <Route
              path="/drafts"
              element={
                <RequireAuth>
                  <Home drafts />
                </RequireAuth>
              }
            />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </Layout>
  );
}
