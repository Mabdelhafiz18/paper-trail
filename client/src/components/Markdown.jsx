import { useEffect, useState, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSlug from "rehype-slug";

export default function Markdown({ children, contents = false }) {
  const root = useRef(null);
  const [headings, setHeadings] = useState([]);
  useEffect(() => {
    if (contents)
      setHeadings(
        [...root.current.querySelectorAll("h1,h2,h3")].map((node) => ({
          id: node.id,
          text: node.textContent,
        })),
      );
  }, [children, contents]);
  return (
    <>
      {headings.length >= 3 && (
        <nav aria-label="Table of contents" className="toc">
          <strong>On this page</strong>
          <ul>
            {headings.map((h) => (
              <li key={h.id}>
                <a href={"#" + h.id}>{h.text}</a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <div className="prose" ref={root}>
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={[[rehypeSlug, { prefix: "section-" }]]}
          skipHtml
        >
          {children}
        </ReactMarkdown>
      </div>
    </>
  );
}
