import {
  createContext,
  useContext,
  useEffect,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";

// Two contexts: pages only set the title, so they subscribe to the (stable)
// setter and don't re-render when the title changes; the shell reads it.
const TitleContext = createContext("");
const SetTitleContext = createContext<Dispatch<SetStateAction<string>>>(
  () => {},
);

export function PageChromeProvider({ children }: { children: ReactNode }) {
  const [title, setTitle] = useState("");
  return (
    <SetTitleContext.Provider value={setTitle}>
      <TitleContext.Provider value={title}>{children}</TitleContext.Provider>
    </SetTitleContext.Provider>
  );
}

export function usePageTitle(): string {
  return useContext(TitleContext);
}

export function useSetPageTitle(title: string): void {
  const setTitle = useContext(SetTitleContext);
  useEffect(() => {
    setTitle(title);
  }, [title, setTitle]);
}
