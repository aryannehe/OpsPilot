import { useEffect, useRef, useState } from 'react';

/**
 * Runs an async loader and tracks { data, error, loading }.
 *
 * Every result is stored with the request key it belongs to (deps + reload counter).
 * `loading` is derived as "the stored result is not for the current key", so the hook
 * never sets state synchronously inside an effect, and late responses from an
 * earlier key are ignored. Previous data stays visible while a new request runs.
 */
export default function useAsync(loader, deps = []) {
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState({ key: null, data: null, error: null });

  // Latest loader without making it a dependency (it is a new closure every render).
  const loaderRef = useRef(loader);
  useEffect(() => {
    loaderRef.current = loader;
  });

  const requestKey = `${JSON.stringify(deps)}#${nonce}`;

  useEffect(() => {
    let live = true;
    loaderRef
      .current()
      .then((data) => live && setState({ key: requestKey, data, error: null }))
      .catch((error) => live && setState({ key: requestKey, data: null, error }));
    return () => {
      live = false;
    };
  }, [requestKey]);

  const loading = state.key !== requestKey;
  return {
    data: state.data,
    error: loading ? null : state.error,
    loading,
    reload: () => setNonce((n) => n + 1),
    setData: (data) => setState((s) => ({ ...s, data })),
  };
}
