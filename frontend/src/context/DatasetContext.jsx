import { createContext, useContext, useState } from "react";

/**
 * Tracks whether the user has imported a dataset in the current browser
 * session.  Initialises to false on every page load/refresh, so pages always
 * start with their empty state and never auto-populate from the persistent
 * database.  Adviser sets hasDataset=true after a successful upload; all
 * other pages read it before deciding whether to fetch or render data.
 */
const DatasetContext = createContext({
  hasDataset: false,
  setHasDataset: () => {},
});

export function DatasetProvider({ children }) {
  const [hasDataset, setHasDataset] = useState(false);
  return (
    <DatasetContext.Provider value={{ hasDataset, setHasDataset }}>
      {children}
    </DatasetContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useDataset = () => useContext(DatasetContext);
