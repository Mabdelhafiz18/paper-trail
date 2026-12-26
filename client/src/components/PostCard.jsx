import { useState } from "react";
import { Link } from "react-router-dom";
import { formatDate } from "../api";

export function Tags({ tags }) {
  return (
    tags.length > 0 && (
      <div className="tags">
        {tags.map((tag) => (
          <Link key={tag} to={"/?tag=" + encodeURIComponent(tag)}>
            {tag}
          </Link>
        ))}
      </div>
    )
  );
}

// A stack of offset sheets in two inks, printed in place of a cover photo.
function Print() {
  return (
    <svg className="print" aria-hidden="true" viewBox="0 0 480 300">
      <rect width="480" height="300" fill="#ebe3ca" />
      <circle cx="314" cy="126" r="102" fill="#ce4225" />
      <g transform="translate(70 212) skewY(-17)">
        {Array.from({ length: 14 }, (_, i) => (
          <path
            key={i}
            transform={"translate(" + i * 4 + " " + i * -6 + ")"}
            d="m0 0 190 -5 108 66 -190 5Z"
            fill="#f9f4df"
            stroke="#153b3a"
            strokeWidth="2"
          />
        ))}
        <path
          transform="translate(52 -84)"
          d="m0 0 190 -5 108 66 -190 5Z"
          fill="#153b3a"
        />
        <g stroke="#f9f4df" strokeWidth="2">
          {Array.from({ length: 9 }, (_, i) => (
            <path
              key={i}
              transform={"translate(" + i * 8 + " " + i * 5 + ")"}
              d="m97 -75 145 -4"
            />
          ))}
        </g>
      </g>
    </svg>
  );
}

export default function PostCard({ post, feature = false }) {
  const [failed, setFailed] = useState(false);
  const draft = post.status === "draft";
  const url = draft ? "/edit/" + post.id : "/posts/" + post.slug;
  const cover = post.cover_url && !failed;
  const date = draft ? post.updated_at : post.published_at;
  return (
    <article className={feature ? "feature" : "entry"}>
      <div className="entry-content">
        <div className="meta">
          {feature && <strong>Latest article</strong>}
          {draft && "Edited "}
          <time dateTime={date}>{formatDate(date)}</time>
          <span>{post.reading_minutes} min read</span>
        </div>
        <h2>
          <Link to={url}>{post.title || "Untitled draft"}</Link>
        </h2>
        {post.excerpt && <p>{post.excerpt}</p>}
        <Tags tags={post.tags} />
      </div>
      {(feature || cover) && (
        <Link to={url} className="cover" aria-hidden="true" tabIndex={-1}>
          {cover ? (
            <img
              src={post.cover_url}
              loading={feature ? "eager" : "lazy"}
              alt=""
              onError={() => setFailed(true)}
            />
          ) : (
            <Print />
          )}
        </Link>
      )}
    </article>
  );
}
