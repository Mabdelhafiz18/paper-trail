import { useState, useEffect } from "react";

// Abort superseded requests and never show one route's data under another URL.
export function useResource(load, key, option) {
  const [request, setRequest] = useState(0);
  const [result, setResult] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    const finish = (value) => {
      if (!controller.signal.aborted)
        setResult({ key, option, request, ...value });
    };
    load(key, option, controller.signal).then(
      (data) => finish({ data }),
      (error) => finish({ error }),
    );
    return () => controller.abort();
  }, [key, option, request, load]);
  const current =
    result.key === key &&
    result.option === option &&
    result.request === request;
  return {
    data: current ? result.data : null,
    error: current ? result.error : null,
    retry: () => setRequest((n) => n + 1),
  };
}
