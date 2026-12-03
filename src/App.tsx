import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleUserRound,
  Heart,
  LogIn,
  MapPin,
  MessageCircle,
  PawPrint,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { api, type AccountType, type CommunityPost, type CurrentUser, type Pagination, type Pet, type PlatformStatistics } from "./api";

const pageNames = ["home", "shelter", "gift", "community", "account"] as const;
type Page = (typeof pageNames)[number];
type AuthMode = "login" | "register";
type PetFilters = {
  search: string;
  city: string;
  species: string;
  minAgeYears: string;
  minAgeMonths: string;
  maxAgeYears: string;
  maxAgeMonths: string;
};

const petPageSize = 16;
const communityPageSize = 4;
const yearOptions = Array.from({ length: 101 }, (_, index) => index);
const monthOptions = Array.from({ length: 12 }, (_, index) => index);

const fallbackImages: Record<Pet["species"], string> = {
  Dog: "https://images.unsplash.com/photo-1552053831-71594a27632d?auto=format&fit=crop&w=900&q=85",
  Cat: "https://images.unsplash.com/photo-1573865526739-10659fec78a5?auto=format&fit=crop&w=900&q=85",
  Rabbit: "https://images.unsplash.com/photo-1585110396000-c9ffd4e4b308?auto=format&fit=crop&w=900&q=85",
  Other: "https://images.unsplash.com/photo-1537151608828-ea2b11777ee8?auto=format&fit=crop&w=900&q=85",
};

function ageLabel(months: number) {
  if (months < 12) return `${months} ${months === 1 ? "month" : "months"}`;
  const years = Math.floor(months / 12);
  const extraMonths = months % 12;
  return extraMonths ? `${years} yr ${extraMonths} mo` : `${years} ${years === 1 ? "year" : "years"}`;
}

function AgeSelect({
  unit,
  value,
  onChange,
  ariaLabel,
  includeAny = true,
  name,
  required = false,
}: {
  unit: "years" | "months";
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  includeAny?: boolean;
  name?: string;
  required?: boolean;
}) {
  const options = unit === "years" ? yearOptions : monthOptions;
  return (
    <label className="age-select-shell">
      <select
        aria-label={ariaLabel}
        name={name}
        value={value}
        required={required}
        onChange={(event) => onChange(event.target.value)}
      >
        {includeAny && <option value="">Any {unit}</option>}
        {options.map((count) => (
          <option value={count} key={count}>
            {count} {unit === "years" ? (count === 1 ? "year" : "years") : (count === 1 ? "month" : "months")}
          </option>
        ))}
      </select>
      <ChevronDown size={13} aria-hidden="true" />
    </label>
  );
}

function PageControls({
  page,
  totalPages,
  onChange,
  label,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  label: string;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav className="page-controls" aria-label={`${label} pages`}>
      <button className="button button-outline" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <ChevronLeft size={16} /> Previous
      </button>
      <span>Page {page} of {totalPages}</span>
      <button className="button button-outline" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
        Next <ChevronRight size={16} />
      </button>
    </nav>
  );
}

function App() {
  const [page, setPage] = useState<Page>(() => {
    const savedPage = window.sessionStorage.getItem("rcd-page");
    return pageNames.find((candidate) => candidate === savedPage) ?? "home";
  });
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [pets, setPets] = useState<Pet[]>([]);
  const [petPage, setPetPage] = useState(1);
  const [petPagination, setPetPagination] = useState<Pagination>({
    page: 1,
    pageSize: petPageSize,
    totalItems: 0,
    totalPages: 0,
  });
  const [petReload, setPetReload] = useState(0);
  const [suggestions, setSuggestions] = useState<Pet[]>([]);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [communityPage, setCommunityPage] = useState(1);
  const [communityPagination, setCommunityPagination] = useState<Pagination>({
    page: 1,
    pageSize: communityPageSize,
    totalItems: 0,
    totalPages: 0,
  });
  const [communityReload, setCommunityReload] = useState(0);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [filters, setFilters] = useState<PetFilters>({
    search: "",
    city: "",
    species: "All pets",
    minAgeYears: "",
    minAgeMonths: "",
    maxAgeYears: "",
    maxAgeMonths: "",
  });
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const [petFormOpen, setPetFormOpen] = useState(false);
  const [selectedPet, setSelectedPet] = useState<Pet | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [loadingPets, setLoadingPets] = useState(true);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [myListings, setMyListings] = useState<Pet[]>([]);
  const [savedPets, setSavedPets] = useState<Pet[]>([]);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [platformStatistics, setPlatformStatistics] = useState<PlatformStatistics | null>(null);
  const [loadingStatistics, setLoadingStatistics] = useState(false);

  const openAuth = (mode: AuthMode) => {
    setError("");
    setAuthMode(mode);
  };
  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  };
  const changePage = (next: Page) => {
    if (page !== next && next === "community") setLoadingPosts(true);
    if (page !== next && (next === "shelter" || next === "gift")) {
      setLoadingPets(true);
      setPetPage(1);
    }
    setPage(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  useEffect(() => {
    window.sessionStorage.setItem("rcd-page", page);
  }, [page]);

  useEffect(() => {
    void api<{ user: CurrentUser | null }>("/auth/me")
      .then(({ user: currentUser }) => {
        setUser(currentUser);
        if (!currentUser) setPage((current) => current === "account" ? "home" : current);
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load your account."));
  }, []);

  const queryString = useMemo(() => {
    const query = new URLSearchParams();
    if (page === "shelter") query.set("source", "shelter");
    if (page === "gift") query.set("source", "gift");
    if (filters.search.trim()) query.set("q", filters.search.trim());
    if (filters.city.trim()) query.set("city", filters.city.trim());
    if (filters.species !== "All pets") {
      const species = filters.species === "Small pets"
        ? "Rabbit"
        : filters.species === "Dogs"
          ? "Dog"
          : filters.species === "Cats"
            ? "Cat"
            : filters.species;
      query.set("species", species);
    }
    if (filters.minAgeYears || filters.minAgeMonths) {
      query.set("minAgeMonths", String((Number(filters.minAgeYears) || 0) * 12 + (Number(filters.minAgeMonths) || 0)));
    }
    if (filters.maxAgeYears || filters.maxAgeMonths) {
      query.set("maxAgeMonths", String((Number(filters.maxAgeYears) || 0) * 12 + (Number(filters.maxAgeMonths) || 0)));
    }
    query.set("page", String(petPage));
    query.set("pageSize", String(petPageSize));
    return query.toString();
  }, [page, filters, petPage]);

  useEffect(() => {
    let active = true;
    setLoadingPets(true);
    const timer = window.setTimeout(() => {
      void api<{ pets: Pet[]; pagination: Pagination }>(`/pets?${queryString}`)
        .then(({ pets: nextPets, pagination }) => {
          if (active) {
            setPets(nextPets);
            setPetPagination(pagination);
          }
        })
        .catch((cause: unknown) => {
          if (active) {
            setPets([]);
            setPetPagination({ page: 1, pageSize: petPageSize, totalItems: 0, totalPages: 0 });
            setError(cause instanceof Error ? cause.message : "Could not load pets.");
          }
        })
        .finally(() => {
          if (active) setLoadingPets(false);
        });
    }, 140);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [queryString, petReload]);

  useEffect(() => {
    void api<{ pets: Pet[] }>("/pets/suggestions")
      .then(({ pets: nextPets }) => setSuggestions(nextPets))
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load suggestions."));
  }, []);

  useEffect(() => {
    if (page !== "community") return;
    let active = true;
    setLoadingPosts(true);
    const query = new URLSearchParams({ page: String(communityPage), pageSize: String(communityPageSize) });
    void api<{ posts: CommunityPost[]; pagination: Pagination }>(`/community/posts?${query}`)
      .then(({ posts: nextPosts, pagination }) => {
        if (!active) return;
        setPosts(nextPosts);
        setCommunityPagination(pagination);
        if (pagination.page !== communityPage) setCommunityPage(pagination.page);
      })
      .catch((cause: unknown) => {
        if (active) {
          setPosts([]);
          setCommunityPagination({ page: 1, pageSize: communityPageSize, totalItems: 0, totalPages: 0 });
          setError(cause instanceof Error ? cause.message : "Could not load community posts.");
        }
      })
      .finally(() => {
        if (active) setLoadingPosts(false);
      });
    return () => {
      active = false;
    };
  }, [communityPage, communityReload, page, user?.id]);

  useEffect(() => {
    if (!user) {
      setFavorites(new Set());
      return;
    }
    void api<{ petIds: string[] }>("/favorites")
      .then(({ petIds }) => setFavorites(new Set(petIds)))
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load saved pets."));
  }, [user?.id]);

  useEffect(() => {
    if (!user || page !== "account") return;
    let active = true;
    setLoadingDashboard(true);
    setLoadingStatistics(true);
    void api<PlatformStatistics>("/account/statistics")
      .then((statistics) => {
        if (active) setPlatformStatistics(statistics);
      })
      .catch((cause: unknown) => {
        if (active) {
          setPlatformStatistics(null);
          setError(cause instanceof Error ? cause.message : "Could not load community statistics.");
        }
      })
      .finally(() => {
        if (active) setLoadingStatistics(false);
      });
    Promise.all([
      api<{ pets: Pet[] }>("/account/listings"),
      api<{ pets: Pet[] }>("/account/favorites"),
    ])
      .then(([{ pets: listings }, { pets: saved }]) => {
        if (!active) return;
        setMyListings(listings);
        setSavedPets(saved);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load your dashboard.");
      })
      .finally(() => {
        if (active) setLoadingDashboard(false);
      });
    return () => {
      active = false;
    };
  }, [page, user?.id]);

  const updateFilters = (partial: Partial<PetFilters>) => {
    setLoadingPets(true);
    setPetPage(1);
    setPetReload((current) => current + 1);
    setFilters((current) => ({ ...current, ...partial }));
  };

  const changePetPage = (nextPage: number) => {
    setLoadingPets(true);
    setPetPage(nextPage);
  };

  const changeCommunityPage = (nextPage: number) => {
    setLoadingPosts(true);
    setCommunityPage(nextPage);
  };

  const onAuthenticated = (currentUser: CurrentUser, mode: AuthMode) => {
    setLoadingPosts(true);
    setUser(currentUser);
    setAuthMode(null);
    setError("");
    notify(mode === "register" ? "Welcome to Raining Cats & Dogs!" : "You're signed in.");
    if (mode === "register" && currentUser.accountType === "personal") setPetFormOpen(true);
  };

  const logout = async () => {
    try {
      await api<void>("/auth/logout", { method: "POST" });
      setLoadingPosts(true);
      setUser(null);
      setPage("home");
      notify("You have signed out.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign out.");
    }
  };

  const toggleFavorite = async (pet: Pet) => {
    if (!user) {
      openAuth("login");
      return;
    }
    const saved = favorites.has(pet.id);
    try {
      await api<void>(`/pets/${pet.id}/favorite`, { method: saved ? "DELETE" : "PUT" });
      setFavorites((current) => {
        const updated = new Set(current);
        if (saved) updated.delete(pet.id);
        else updated.add(pet.id);
        return updated;
      });
      if (!saved) {
        window.setTimeout(() => {
          void api<{ pets: Pet[] }>("/pets/suggestions")
            .then(({ pets: next }) => setSuggestions(next))
            .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load suggestions."));
        }, 3 * 60 * 1000);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update saved pets.");
    }
  };

  const openPet = async (pet: Pet) => {
    setSelectedPet(pet);
    try {
      const { pet: viewedPet } = await api<{ pet: Pet }>(`/pets/${pet.id}`);
      setSelectedPet(viewedPet);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load pet details.");
    }
  };

  const addPet = async (data: FormData) => {
    const photoUrls = data.getAll("photoUrls").map(String).map((photo) => photo.trim()).filter(Boolean);
    const photoFiles = data.getAll("photoFiles").filter((file): file is File => file instanceof File);
    if (photoUrls.length + photoFiles.length === 0) {
      setError("Add at least one photo using a URL or a file from your device.");
      return;
    }
    if (photoUrls.length + photoFiles.length > 10) {
      setError("A pet listing can have at most ten photos.");
      return;
    }
    const payload = {
      name: String(data.get("name") ?? ""),
      species: String(data.get("species") ?? ""),
      breed: String(data.get("breed") ?? ""),
      ageMonths: Number(data.get("ageYears")) * 12 + Number(data.get("ageMonths")),
      city: String(data.get("city") ?? ""),
      description: String(data.get("description") ?? ""),
    };
    try {
      let photos = photoUrls;
      if (photoFiles.length) {
        const uploadData = new FormData();
        photoFiles.forEach((file) => uploadData.append("photos", file));
        const uploaded = await api<{ photos: string[] }>("/uploads", {
          method: "POST",
          body: uploadData,
        });
        photos = [...photos, ...uploaded.photos];
      }
      await api<{ pet: Pet }>("/pets", { method: "POST", body: JSON.stringify({ ...payload, photos }) });
      setPetFormOpen(false);
      changePage("account");
      notify("Your pet listing is live.");
      setFilters((current) => ({
        ...current,
        search: "",
        city: "",
        species: "All pets",
        minAgeYears: "",
        minAgeMonths: "",
        maxAgeYears: "",
        maxAgeMonths: "",
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create the pet listing.");
    }
  };

  const createPost = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      await api("/community/posts", {
        method: "POST",
        body: JSON.stringify({ title: data.get("title"), body: data.get("body") }),
      });
      form.reset();
      setCommunityPage(1);
      refreshPosts();
      notify("Your post is live.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not publish the post.");
    }
  };

  function refreshPosts() {
    setLoadingPosts(true);
    setCommunityReload((current) => current + 1);
  }

  const addComment = async (event: FormEvent<HTMLFormElement>, postId: string) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      await api(`/community/posts/${postId}/comments`, {
        method: "POST",
        body: JSON.stringify({ body: data.get("body") }),
      });
      form.reset();
      refreshPosts();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add your comment.");
    }
  };

  const toggleLike = async (post: CommunityPost) => {
    if (!user) {
      openAuth("login");
      return;
    }
    try {
      await api<void>(`/community/posts/${post.id}/like`, {
        method: post.likedByMe ? "DELETE" : "PUT",
      });
      refreshPosts();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update the post.");
    }
  };

  const refreshDashboard = async () => {
    const [{ pets: listings }, { pets: saved }, statistics] = await Promise.all([
      api<{ pets: Pet[] }>("/account/listings"),
      api<{ pets: Pet[] }>("/account/favorites"),
      api<PlatformStatistics>("/account/statistics"),
    ]);
    setMyListings(listings);
    setSavedPets(saved);
    setPlatformStatistics(statistics);
  };

  const updatePetStatus = async (pet: Pet) => {
    const status = pet.status === "taken" ? "available" : "taken";
    try {
      const { pet: updatedPet } = await api<{ pet: Pet }>(`/pets/${pet.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setMyListings((current) => current.map((item) => item.id === pet.id ? updatedPet : item));
      setSavedPets((current) => current.map((item) => item.id === pet.id ? updatedPet : item));
      if (status === "taken") setPets((current) => current.filter((item) => item.id !== pet.id));
      setPetReload((current) => current + 1);
      await refreshDashboard();
      notify(status === "taken" ? "Marked as adopted. It will be removed in 24 hours." : "Your listing is available again.");
      void api<{ pets: Pet[] }>("/pets/suggestions").then(({ pets: next }) => setSuggestions(next));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this listing.");
    }
  };

  const deletePet = async (pet: Pet) => {
    if (!window.confirm(`Permanently delete ${pet.name}'s listing?`)) return;
    try {
      await api<void>(`/pets/${pet.id}`, { method: "DELETE" });
      setMyListings((current) => current.filter((item) => item.id !== pet.id));
      setSavedPets((current) => current.filter((item) => item.id !== pet.id));
      setFavorites((current) => {
        const next = new Set(current);
        next.delete(pet.id);
        return next;
      });
      setPets((current) => current.filter((item) => item.id !== pet.id));
      setSuggestions((current) => current.filter((item) => item.id !== pet.id));
      setPetReload((current) => current + 1);
      notify("Pet listing deleted.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete this listing.");
    }
  };

  const updateProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = Object.fromEntries(data.entries());
    if (!payload.currentPassword && !payload.newPassword) {
      delete payload.currentPassword;
      delete payload.newPassword;
    }
    try {
      const result = await api<{ user: CurrentUser }>("/account/profile", {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setUser(result.user);
      for (const fieldName of ["currentPassword", "newPassword"]) {
        const field = form.elements.namedItem(fieldName);
        if (field instanceof HTMLInputElement) field.value = "";
      }
      notify("Your account details have been updated.");
      refreshPosts();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update your account.");
    }
  };

  const deleteAccount = async () => {
    if (!window.confirm("Delete your account and pet listings? Your posts and comments will remain as deleted_user.")) return;
    try {
      await api<void>("/account", { method: "DELETE" });
      setUser(null);
      setPage("home");
      setFavorites(new Set());
      setMyListings([]);
      setSavedPets([]);
      refreshPosts();
      notify("Your account has been deleted.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete your account.");
    }
  };

  const deletePost = async (post: CommunityPost) => {
    if (!window.confirm("Delete this post and its comments?")) return;
    try {
      await api<void>(`/community/posts/${post.id}`, { method: "DELETE" });
      refreshPosts();
      notify("Your post has been deleted.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete this post.");
    }
  };

  const deleteComment = async (postId: string, commentId: string) => {
    if (!window.confirm("Delete this comment?")) return;
    try {
      await api<void>(`/community/posts/${postId}/comments/${commentId}`, { method: "DELETE" });
      refreshPosts();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete this comment.");
    }
  };

  const handleAddPet = () => {
    if (!user) {
      openAuth("register");
      return;
    }
    setPetFormOpen(true);
  };

  const pageTitle = page === "shelter"
    ? "Shelter pets"
    : page === "gift"
      ? "Pets looking for a new home"
      : page === "account"
        ? "Your account"
        : "Pets near you";

  return (
    <div className="app-shell">
      <header className="site-header">
        <button className="brand" onClick={() => changePage("home")} aria-label="Raining Cats and Dogs home">
          <span className="brand-mark"><PawPrint size={21} /></span>
          <span>raining cats <i>&</i> dogs</span>
        </button>
        <nav className="main-nav" aria-label="Main navigation">
          <button className={page === "home" ? "active" : ""} onClick={() => changePage("home")}>Home</button>
          <button className={page === "shelter" ? "active" : ""} onClick={() => changePage("shelter")}>Adopt</button>
          <button className={page === "gift" ? "active" : ""} onClick={() => changePage("gift")}>Rehoming</button>
          <button className={page === "community" ? "active" : ""} onClick={() => changePage("community")}>Community</button>
        </nav>
        <div className="header-actions">
          {user ? (
            <>
              <span className="account-greeting">Hi, {user.accountType === "shelter" ? user.shelter?.name : user.firstName}</span>
              <button className={`text-button account-link ${page === "account" ? "active" : ""}`} onClick={() => changePage("account")}><CircleUserRound size={16} /> Account</button>
              <button className="button button-outline" onClick={handleAddPet}><Plus size={16} /> Add a pet</button>
              <button className="mobile-add" onClick={handleAddPet} aria-label="Add a pet"><Plus size={18} /></button>
              <button className="text-button" onClick={logout}>Sign out</button>
            </>
          ) : (
            <>
              <button className="text-button" onClick={() => openAuth("login")}><LogIn size={15} /> Log in</button>
              <button className="button button-primary" onClick={() => openAuth("register")}>Create account</button>
              <button className="mobile-add" onClick={handleAddPet}><Plus size={18} /></button>
            </>
          )}
        </div>
      </header>

      <main>
        {page === "home" && (
          <>
            <section className="hero">
              <div className="hero-copy">
                <span className="eyebrow"><PawPrint size={14} /> GOOD PEOPLE. GOOD PETS.</span>
                <h1>Every paw deserves <em>a place to call home.</em></h1>
                <p>Meet pets from local shelters and caring people finding them a new home.</p>
                <form className="search-bar" onSubmit={(event) => { event.preventDefault(); changePage("shelter"); }}>
                  <label><Search size={17} /><input value={filters.search} onChange={(event) => updateFilters({ search: event.target.value })} placeholder="Name, breed, or city" aria-label="Search pets" /></label>
                  <label><MapPin size={17} /><input value={filters.city} onChange={(event) => updateFilters({ city: event.target.value })} placeholder="Any city" aria-label="Filter by city" /></label>
                  <button className="button button-primary" aria-label="Search"><ArrowRight size={17} /></button>
                </form>
              </div>
            </section>
            <section className="content-section">
              <SectionHeading
                eyebrow="A LITTLE EXTRA LOVE"
                title="Waiting for their person"
                actionLabel="Browse pets"
                onAction={() => changePage("shelter")}
              />
              {suggestions.length ? (
                <PetGrid pets={suggestions} favorites={favorites} onFavorite={toggleFavorite} onSelect={openPet} />
              ) : (
                <p className="empty-note">Pet suggestions will appear once listings are added.</p>
              )}
            </section>
          </>
        )}

        {(page === "shelter" || page === "gift") && (
          <section className="content-section browse-page">
            <SectionHeading
              eyebrow={page === "shelter" ? "FROM LOCAL SHELTERS" : "REHOMING WITH CARE"}
              title={pageTitle}
              note="Filter by location, pet type, and age to find a good match."
            />
            <div className="filter-toolbar">
              <label className="filter-field"><Search size={16} /><input value={filters.search} onChange={(event) => updateFilters({ search: event.target.value })} placeholder="Name, breed, or city" aria-label="Search pets" /></label>
              <label className="filter-field"><MapPin size={16} /><input value={filters.city} onChange={(event) => updateFilters({ city: event.target.value })} placeholder="Any city" aria-label="Filter by city" /></label>
              <label className="filter-select"><select value={filters.species} onChange={(event) => updateFilters({ species: event.target.value })} aria-label="Filter by pet type"><option>All pets</option><option>Dogs</option><option>Cats</option><option>Small pets</option><option>Other</option></select><ChevronDown size={15} /></label>
              <div className="age-filter">
                <span>Age from</span>
                <div className="age-select-pair">
                  <AgeSelect unit="years" value={filters.minAgeYears} onChange={(value) => updateFilters({ minAgeYears: value })} ariaLabel="Minimum age, years" />
                  <AgeSelect unit="months" value={filters.minAgeMonths} onChange={(value) => updateFilters({ minAgeMonths: value })} ariaLabel="Minimum age, months" />
                </div>
              </div>
              <div className="age-filter">
                <span>Age to</span>
                <div className="age-select-pair">
                  <AgeSelect unit="years" value={filters.maxAgeYears} onChange={(value) => updateFilters({ maxAgeYears: value })} ariaLabel="Maximum age, years" />
                  <AgeSelect unit="months" value={filters.maxAgeMonths} onChange={(value) => updateFilters({ maxAgeMonths: value })} ariaLabel="Maximum age, months" />
                </div>
              </div>
              <span className="result-count">{loadingPets ? "Updating…" : `${petPagination.totalItems} pets`}</span>
            </div>
            {loadingPets ? <p className="empty-note">Finding pets…</p> : pets.length ? (
              <>
                <PetGrid pets={pets} favorites={favorites} onFavorite={toggleFavorite} onSelect={openPet} />
                <PageControls
                  page={petPagination.page}
                  totalPages={petPagination.totalPages}
                  onChange={changePetPage}
                  label="Pet listings"
                />
              </>
            ) : (
              <div className="empty-state"><PawPrint size={28} /><h2>No pets found</h2><p>Try changing a filter, or check back soon for new listings.</p></div>
            )}
          </section>
        )}

        {page === "community" && (
          <section className="content-section community-page">
            <SectionHeading
              eyebrow="THE COMMUNITY"
              title="A good place to ask"
              note="Share the questions, stories, and little wins that come with loving a pet."
            />
            {user ? (
              <form className="post-composer" onSubmit={createPost}>
                <label>What would you like to share?<input name="title" required maxLength={180} placeholder="A question, a story, a little win…" /></label>
                <label>More details<textarea name="body" required maxLength={4000} rows={3} placeholder="Give the community a little more context…" /></label>
                <button className="button button-primary"><Send size={15} /> Publish post</button>
              </form>
            ) : (
              <div className="sign-in-prompt"><span><ShieldCheck size={18} /> Sign in to post or join the conversation.</span><button className="button button-primary" onClick={() => openAuth("login")}>Log in</button></div>
            )}
            {loadingPosts ? <p className="empty-note">Loading conversations…</p> : (
              <>
                <div className="community-list">
                  {posts.map((post) => (
                    <CommunityCard
                      key={post.id}
                      post={post}
                      user={user}
                      onLogin={() => openAuth("login")}
                      onLike={() => void toggleLike(post)}
                      onComment={(event) => void addComment(event, post.id)}
                      onDeletePost={() => void deletePost(post)}
                      onDeleteComment={(commentId) => void deleteComment(post.id, commentId)}
                    />
                  ))}
                  {!posts.length && <p className="empty-note">No discussions yet. Start the first one.</p>}
                </div>
                <PageControls
                  page={communityPagination.page}
                  totalPages={communityPagination.totalPages}
                  onChange={changeCommunityPage}
                  label="Community posts"
                />
              </>
            )}
          </section>
        )}
        {page === "account" && user && (
          <AccountDashboard
            user={user}
            listings={myListings}
            savedPets={savedPets}
            loading={loadingDashboard}
            platformStatistics={platformStatistics}
            loadingStatistics={loadingStatistics}
            onProfileSubmit={updateProfile}
            onAddPet={handleAddPet}
            onSelectPet={openPet}
            onUpdatePetStatus={(pet) => void updatePetStatus(pet)}
            onDeletePet={(pet) => void deletePet(pet)}
            onDeleteAccount={() => void deleteAccount()}
          />
        )}
      </main>

      <footer className="site-footer">
        <span><PawPrint size={16} /> Raining Cats & Dogs</span>
        <span>Helping good pets find good people.</span>
      </footer>

      {error && <div className="notice notice-error" role="alert"><span>{error}</span><button onClick={() => setError("")} aria-label="Dismiss error"><X size={15} /></button></div>}
      {toast && <div className="toast"><Check size={16} /> {toast}</div>}
      {authMode && (
        <AuthModal
          mode={authMode}
          onClose={() => setAuthMode(null)}
          onModeChange={setAuthMode}
          onAuthenticated={onAuthenticated}
          onError={setError}
        />
      )}
      {petFormOpen && user && (
        <PetFormModal
          user={user}
          onClose={() => setPetFormOpen(false)}
          onSubmit={addPet}
        />
      )}
      {selectedPet && (
        <PetDetailsModal
          pet={selectedPet}
          saved={favorites.has(selectedPet.id)}
          onClose={() => setSelectedPet(null)}
          onFavorite={() => void toggleFavorite(selectedPet)}
        />
      )}
    </div>
  );
}

function SectionHeading({
  eyebrow,
  title,
  note,
  actionLabel,
  onAction,
}: {
  eyebrow: string;
  title: string;
  note?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="section-heading">
      <div>
        <span className="eyebrow"><PawPrint size={13} /> {eyebrow}</span>
        <h2>{title}</h2>
        {note && <p>{note}</p>}
      </div>
      {actionLabel && onAction && <button className="link-button" onClick={onAction}>{actionLabel} <ArrowRight size={15} /></button>}
    </div>
  );
}

function PetGrid({
  pets,
  favorites,
  onFavorite,
  onSelect,
}: {
  pets: Pet[];
  favorites: Set<string>;
  onFavorite: (pet: Pet) => void;
  onSelect: (pet: Pet) => void;
}) {
  return (
    <div className="pet-grid">
      {pets.map((pet) => (
        <article className="pet-card" key={pet.id}>
          <div className="pet-image">
            <button className="image-action" onClick={() => onSelect(pet)} aria-label={`View ${pet.name}`}>
              <img src={pet.photos[0] || fallbackImages[pet.species]} alt={pet.name} loading="lazy" />
            </button>
            <span className="source-pill">{pet.source === "shelter" ? "Shelter" : "Rehoming"}</span>
            <button className={`favorite-button ${favorites.has(pet.id) ? "saved" : ""}`} onClick={() => onFavorite(pet)} aria-label={favorites.has(pet.id) ? `Unsave ${pet.name}` : `Save ${pet.name}`} aria-pressed={favorites.has(pet.id)}>
              <Heart size={17} fill={favorites.has(pet.id) ? "currentColor" : "none"} />
            </button>
          </div>
          <button className="pet-info" onClick={() => onSelect(pet)}>
            <span className="pet-title"><strong>{pet.name}</strong><small>{pet.species}</small></span>
            <span>{pet.breed} · {ageLabel(pet.ageMonths)}</span>
            <span className="pet-city"><MapPin size={13} /> {pet.city}</span>
          </button>
        </article>
      ))}
    </div>
  );
}

function CommunityCard({
  post,
  user,
  onLogin,
  onLike,
  onComment,
  onDeletePost,
  onDeleteComment,
}: {
  post: CommunityPost;
  user: CurrentUser | null;
  onLogin: () => void;
  onLike: () => void;
  onComment: (event: FormEvent<HTMLFormElement>) => void;
  onDeletePost: () => void;
  onDeleteComment: (commentId: string) => void;
}) {
  return (
    <article className="community-post">
      <div className="post-byline">
        <span className="avatar">{post.author.name.slice(0, 1).toUpperCase()}</span>
        <span><strong>{post.author.name}</strong><small>{post.author.accountType === "shelter" ? "Shelter account" : "Community member"}</small></span>
        <time dateTime={post.createdAt}>{new Date(post.createdAt).toLocaleDateString()}</time>
      </div>
      {post.ownedByMe && <button className="delete-content-button" onClick={onDeletePost}><Trash2 size={14} /> Delete post</button>}
      <h3>{post.title}</h3>
      <p className="post-body">{post.body}</p>
      <div className="post-actions">
        <button className={post.likedByMe ? "liked" : ""} onClick={user ? onLike : onLogin} aria-pressed={post.likedByMe}>
          <Heart size={16} fill={post.likedByMe ? "currentColor" : "none"} /> {post.likeCount} likes
        </button>
        <span><MessageCircle size={16} /> {post.comments.length} comments</span>
      </div>
      {post.comments.map((comment) => (
        <div className="comment" key={comment.id}>
          <div className="comment-byline">
            <strong>{comment.author}</strong>
            <time dateTime={comment.createdAt}>{new Date(comment.createdAt).toLocaleDateString()}</time>
            {comment.ownedByMe && <button className="delete-icon-button" onClick={() => onDeleteComment(comment.id)} aria-label="Delete your comment"><Trash2 size={13} /></button>}
          </div>
          <span>{comment.body}</span>
        </div>
      ))}
      {user ? (
        <form className="comment-form" onSubmit={onComment}>
          <input name="body" required maxLength={2000} placeholder="Write a comment…" aria-label={`Comment on ${post.title}`} />
          <button className="button button-primary" aria-label="Send comment"><Send size={15} /></button>
        </form>
      ) : (
        <button className="comment-login" onClick={onLogin}>Log in to comment</button>
      )}
    </article>
  );
}

function AccountDashboard({
  user,
  listings,
  savedPets,
  loading,
  platformStatistics,
  loadingStatistics,
  onProfileSubmit,
  onAddPet,
  onSelectPet,
  onUpdatePetStatus,
  onDeletePet,
  onDeleteAccount,
}: {
  user: CurrentUser;
  listings: Pet[];
  savedPets: Pet[];
  loading: boolean;
  platformStatistics: PlatformStatistics | null;
  loadingStatistics: boolean;
  onProfileSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onAddPet: () => void;
  onSelectPet: (pet: Pet) => void;
  onUpdatePetStatus: (pet: Pet) => void;
  onDeletePet: (pet: Pet) => void;
  onDeleteAccount: () => void;
}) {
  return (
    <section className="content-section account-page">
      <div className="dashboard-heading">
        <div>
          <span className="eyebrow"><CircleUserRound size={14} /> ACCOUNT DASHBOARD</span>
          <h1>Your account</h1>
          <p>Manage your details, listings, and saved pets in one place.</p>
        </div>
        <button className="button button-primary" onClick={onAddPet}><Plus size={16} /> Add a pet</button>
      </div>

      <section className="dashboard-panel site-statistics-panel">
        <div className="dashboard-section-heading statistics-heading">
          <div><span className="eyebrow">COMMUNITY OVERVIEW</span><h2>Last 30 days</h2></div>
          <span className="statistics-audience">All members</span>
        </div>
        {loadingStatistics ? (
          <p className="empty-note">Loading community statistics…</p>
        ) : platformStatistics ? (
          <>
            <div className="site-statistics-grid">
              <div className="site-statistic"><span>Pet detail views</span><strong>{platformStatistics.petViews.toLocaleString()}</strong></div>
              <div className="site-statistic"><span>Added to favorites</span><strong>{platformStatistics.favoritesAdded.toLocaleString()}</strong></div>
              <div className="site-statistic"><span>Marked as adopted</span><strong>{platformStatistics.petsAdopted.toLocaleString()}</strong></div>
            </div>
            <p className="statistics-note">Listings later returned to available are removed from the adoption total.</p>
          </>
        ) : (
          <p className="empty-note">Community statistics are unavailable right now.</p>
        )}
      </section>

      <div className="dashboard-grid">
        <section className="dashboard-panel profile-panel">
          <span className="eyebrow">YOUR DETAILS</span>
          <h2>Account information</h2>
          <form
            key={`${user.id}-${user.email}-${user.city}-${user.phone}-${user.firstName}-${user.lastName}-${user.shelter?.name}-${user.shelter?.address}-${user.shelter?.phone}`}
            className="auth-form account-form"
            onSubmit={onProfileSubmit}
          >
            {user.accountType === "personal" ? (
              <div className="form-row">
                <label>First name<input name="firstName" required maxLength={80} defaultValue={user.firstName} /></label>
                <label>Last name<input name="lastName" required maxLength={80} defaultValue={user.lastName} /></label>
              </div>
            ) : (
              <>
                <label>Shelter name<input name="shelterName" required maxLength={140} defaultValue={user.shelter?.name ?? ""} /></label>
                <label>Shelter address<input name="shelterAddress" required maxLength={240} defaultValue={user.shelter?.address ?? ""} /></label>
                <label>Public shelter phone<input name="shelterPhone" type="tel" required maxLength={40} defaultValue={user.shelter?.phone ?? ""} /></label>
              </>
            )}
            <label>Email<input name="email" type="email" required defaultValue={user.email} /></label>
            <div className="form-row">
              <label>City<input name="city" required maxLength={100} defaultValue={user.city} /></label>
              <label>Phone number<input name="phone" type="tel" required maxLength={40} defaultValue={user.phone} /></label>
            </div>
            <div className="password-change">
              <strong>Change password <span className="optional">(optional)</span></strong>
              <div className="form-row">
                <label>Current password<input name="currentPassword" type="password" autoComplete="current-password" /></label>
                <label>New password<input name="newPassword" type="password" minLength={8} autoComplete="new-password" /></label>
              </div>
            </div>
            <button className="button button-primary button-wide">Save account changes</button>
          </form>
        </section>

        <div className="dashboard-lists">
          <section className="dashboard-panel">
            <div className="dashboard-section-heading">
              <div><span className="eyebrow">YOUR PETS</span><h2>Your listings</h2></div>
              <span className="dashboard-count">{listings.length}</span>
            </div>
            {loading ? <p className="empty-note">Loading your listings…</p> : listings.length ? (
              <div className="dashboard-pet-list">
                {listings.map((pet) => (
                  <DashboardPetCard
                    key={pet.id}
                    pet={pet}
                    managed
                    onSelect={onSelectPet}
                    onUpdateStatus={onUpdatePetStatus}
                    onDelete={onDeletePet}
                  />
                ))}
              </div>
            ) : <p className="empty-note">You haven’t posted any pets yet.</p>}
          </section>

          <section className="dashboard-panel">
            <div className="dashboard-section-heading">
              <div><span className="eyebrow">BOOKMARKED</span><h2>Saved pets</h2></div>
              <span className="dashboard-count">{savedPets.length}</span>
            </div>
            {loading ? <p className="empty-note">Loading saved pets…</p> : savedPets.length ? (
              <div className="dashboard-pet-list">
                {savedPets.map((pet) => <DashboardPetCard key={pet.id} pet={pet} onSelect={onSelectPet} />)}
              </div>
            ) : <p className="empty-note">Pets you save will appear here.</p>}
          </section>
        </div>
      </div>

      <section className="danger-zone">
        <div><strong>Delete account</strong><p>Your pet listings and account details will be deleted. Your posts and comments will remain as “deleted_user”.</p></div>
        <button className="button danger-button" onClick={onDeleteAccount}><Trash2 size={15} /> Delete my account</button>
      </section>
    </section>
  );
}

function DashboardPetCard({
  pet,
  managed = false,
  onSelect,
  onUpdateStatus,
  onDelete,
}: {
  pet: Pet;
  managed?: boolean;
  onSelect: (pet: Pet) => void;
  onUpdateStatus?: (pet: Pet) => void;
  onDelete?: (pet: Pet) => void;
}) {
  const taken = pet.status === "taken";
  return (
    <article className={`dashboard-pet ${taken ? "is-taken" : ""}`}>
      <button className="dashboard-pet-info" onClick={() => onSelect(pet)} disabled={taken}>
        <img src={pet.photos[0] || fallbackImages[pet.species]} alt="" />
        <span><strong>{pet.name}</strong><small>{pet.breed} · {ageLabel(pet.ageMonths)} · {pet.city}</small></span>
      </button>
      <span className={`listing-status ${taken ? "taken" : ""}`}>{taken ? "Adopted" : "Available"}</span>
      {taken && pet.takenAt && <small className="expiry-note">Removed 24 hours after marking adopted</small>}
      {managed && (
        <div className="dashboard-pet-actions">
          <button className="button button-outline" onClick={() => onUpdateStatus?.(pet)}>{taken ? "Mark available" : "Mark as adopted"}</button>
          <button className="delete-icon-button" onClick={() => onDelete?.(pet)} aria-label={`Delete ${pet.name} listing`}><Trash2 size={15} /></button>
        </div>
      )}
    </article>
  );
}

function AuthModal({
  mode,
  onClose,
  onModeChange,
  onAuthenticated,
  onError,
}: {
  mode: AuthMode;
  onClose: () => void;
  onModeChange: (mode: AuthMode) => void;
  onAuthenticated: (user: CurrentUser, mode: AuthMode) => void;
  onError: (message: string) => void;
}) {
  const [accountType, setAccountType] = useState<AccountType>("personal");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const registering = mode === "register";

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setFormError("");
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form.entries());
    if (registering) payload.accountType = accountType;
    try {
      const result = await api<{ user: CurrentUser }>(`/auth/${registering ? "register" : "login"}`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      onAuthenticated(result.user, mode);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not authenticate.";
      setFormError(message);
      onError(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="form-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="modal-close" onClick={onClose} aria-label="Close"><X size={19} /></button>
        <span className="modal-mark"><PawPrint size={19} /></span>
        <span className="eyebrow">{registering ? "JOIN THE COMMUNITY" : "WELCOME BACK"}</span>
        <h2 id="auth-title">{registering ? "Create your account" : "Log in"}</h2>
        <p className="modal-intro">{registering ? "Choose an account type. You can update your details later." : "Sign in to save pets and join the conversation."}</p>
        <form className="auth-form" onSubmit={submit}>
          {registering && (
            <>
              <div className="account-type-picker" role="group" aria-label="Account type">
                <button type="button" className={accountType === "personal" ? "selected" : ""} onClick={() => setAccountType("personal")}>Personal</button>
                <button type="button" className={accountType === "shelter" ? "selected" : ""} onClick={() => setAccountType("shelter")}>Shelter</button>
              </div>
              {accountType === "personal" && (
                <div className="form-row">
                  <label>First name<input name="firstName" required maxLength={80} autoComplete="given-name" /></label>
                  <label>Last name<input name="lastName" required maxLength={80} autoComplete="family-name" /></label>
                </div>
              )}
            </>
          )}
          <label>Email<input name="email" type="email" required autoComplete="email" /></label>
          <label>Password<input name="password" type="password" required minLength={registering ? 8 : 1} autoComplete={registering ? "new-password" : "current-password"} /></label>
          {registering && (
            <>
              <div className="form-row">
                <label>City<input name="city" required maxLength={100} autoComplete="address-level2" /></label>
                <label>Phone number<input name="phone" type="tel" required maxLength={40} autoComplete="tel" /></label>
              </div>
              {accountType === "shelter" && (
                <>
                  <label>Shelter name<input name="shelterName" required maxLength={140} /></label>
                  <label>Shelter address<input name="shelterAddress" required maxLength={240} placeholder="Street address" autoComplete="street-address" /></label>
                  <label>Public shelter phone<input name="shelterPhone" type="tel" required maxLength={40} /></label>
                  <p className="form-hint">The shelter address and public phone will appear on its pet listings.</p>
                </>
              )}
            </>
          )}
          {formError && <p className="form-error" role="alert">{formError}</p>}
          <button className="button button-primary button-wide" disabled={busy}>{busy ? "Please wait…" : registering ? "Create account" : "Log in"} <ArrowRight size={16} /></button>
        </form>
        <p className="modal-switch">
          {registering ? "Already have an account?" : "New to Raining Cats & Dogs?"}{" "}
          <button onClick={() => onModeChange(registering ? "login" : "register")}>{registering ? "Log in" : "Create account"}</button>
        </p>
      </section>
    </div>
  );
}

function PetFormModal({
  user,
  onClose,
  onSubmit,
}: {
  user: CurrentUser;
  onClose: () => void;
  onSubmit: (data: FormData) => void;
}) {
  const [photoUrls, setPhotoUrls] = useState([""]);
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [photoError, setPhotoError] = useState("");
  const [ageYears, setAgeYears] = useState("0");
  const [ageMonths, setAgeMonths] = useState("0");
  const photoCount = photoUrls.filter((url) => url.trim()).length + photoFiles.length;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (photoCount < 1) {
      setPhotoError("Add at least one photo using a URL or a file from your device.");
      return;
    }
    if (photoCount > 10) {
      setPhotoError("A pet listing can have at most ten photos.");
      return;
    }
    const data = new FormData(event.currentTarget);
    data.delete("photoUrls");
    photoUrls.forEach((url) => {
      if (url.trim()) data.append("photoUrls", url.trim());
    });
    photoFiles.forEach((file) => data.append("photoFiles", file));
    void onSubmit(data);
  };

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="form-modal pet-form-modal" role="dialog" aria-modal="true" aria-labelledby="pet-form-title">
        <button className="modal-close" onClick={onClose} aria-label="Close"><X size={19} /></button>
        <span className="modal-mark"><PawPrint size={19} /></span>
        <span className="eyebrow">{user.accountType === "shelter" ? "SHELTER LISTING" : "A NEW HOME AWAITS"}</span>
        <h2 id="pet-form-title">{user.accountType === "shelter" ? "Add a shelter pet" : "Post a pet for rehoming"}</h2>
        <p className="modal-intro">Your contact {user.accountType === "shelter" ? "shelter phone and address" : "phone number"} will be shown on this listing.</p>
        <form className="auth-form" onSubmit={submit}>
          <div className="form-row">
            <label>Pet name<input name="name" required maxLength={80} /></label>
            <label className="select-field">Pet type<select name="species" required><option>Dog</option><option>Cat</option><option>Rabbit</option><option>Other</option></select><ChevronDown size={15} /></label>
          </div>
          <div className="form-row">
            <label>Breed<input name="breed" required maxLength={100} /></label>
            <div className="age-picker-field">
              <span>Age</span>
              <div className="age-select-pair">
                <AgeSelect
                  unit="years"
                  value={ageYears}
                  onChange={setAgeYears}
                  ariaLabel="Pet age, years"
                  includeAny={false}
                  name="ageYears"
                  required
                />
                <AgeSelect
                  unit="months"
                  value={ageMonths}
                  onChange={setAgeMonths}
                  ariaLabel="Pet age, months"
                  includeAny={false}
                  name="ageMonths"
                  required
                />
              </div>
            </div>
          </div>
          <label>City<input name="city" required maxLength={100} defaultValue={user.city} /></label>
          <div className="photo-input-section">
            <div className="photo-input-heading">
              <strong>Photos <span className="required-note">at least 1, up to 10</span></strong>
              <button
                type="button"
                className="link-button"
                disabled={photoCount >= 10}
                onClick={() => {
                  setPhotoUrls((current) => [...current, ""]);
                  setPhotoError("");
                }}
              >
                <Plus size={14} /> Add photo URL
              </button>
            </div>
            {photoUrls.map((url, index) => (
              <div className="photo-url-row" key={`url-${index}`}>
                <input
                  type="url"
                  value={url}
                  maxLength={2000}
                  placeholder="https://…"
                  aria-label={`Photo URL ${index + 1}`}
                  onChange={(event) => {
                    setPhotoUrls((current) => current.map((item, itemIndex) => itemIndex === index ? event.target.value : item));
                    setPhotoError("");
                  }}
                />
                {photoUrls.length > 1 && (
                  <button type="button" className="delete-icon-button" onClick={() => setPhotoUrls((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove photo URL ${index + 1}`}>
                    <X size={15} />
                  </button>
                )}
              </div>
            ))}
            <label className="upload-field">
              <Camera size={17} />
              <span>Select photos from your device</span>
              <small>{photoFiles.length} selected</small>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={(event) => {
                  const incoming = Array.from(event.currentTarget.files ?? []);
                  if (photoCount + incoming.length > 10) {
                    setPhotoError("A pet listing can have at most ten photos.");
                    event.currentTarget.value = "";
                    return;
                  }
                  setPhotoFiles((current) => [...current, ...incoming]);
                  setPhotoError("");
                  event.currentTarget.value = "";
                }}
              />
            </label>
            {photoFiles.length > 0 && (
              <ul className="selected-files">
                {photoFiles.map((file, index) => (
                  <li key={`${file.name}-${file.lastModified}-${index}`}>
                    <span>{file.name}</span>
                    <button type="button" className="delete-icon-button" onClick={() => setPhotoFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove ${file.name}`}>
                      <X size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {photoError && <p className="form-error" role="alert">{photoError}</p>}
          </div>
          <label>About this pet<textarea name="description" rows={4} required maxLength={2400} placeholder="Personality, needs, and what kind of home would suit them…" /></label>
          <button className="button button-primary button-wide">Publish pet listing <ArrowRight size={16} /></button>
        </form>
      </section>
    </div>
  );
}

function PetDetailsModal({
  pet,
  saved,
  onClose,
  onFavorite,
}: {
  pet: Pet;
  saved: boolean;
  onClose: () => void;
  onFavorite: () => void;
}) {
  const photos = pet.photos.length ? pet.photos : [fallbackImages[pet.species]];
  const [activePhoto, setActivePhoto] = useState(0);
  useEffect(() => setActivePhoto(0), [pet.id]);

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="pet-details-modal" role="dialog" aria-modal="true" aria-labelledby="pet-detail-title">
        <button className="modal-close" onClick={onClose} aria-label="Close pet details"><X size={19} /></button>
        <div className="details-gallery">
          <img className="details-photo" src={photos[activePhoto]} alt={`${pet.name}, photo ${activePhoto + 1}`} />
          {photos.length > 1 && (
            <>
              <button className="photo-nav photo-nav-previous" onClick={() => setActivePhoto((current) => (current - 1 + photos.length) % photos.length)} aria-label="Previous photo"><ChevronLeft size={20} /></button>
              <button className="photo-nav photo-nav-next" onClick={() => setActivePhoto((current) => (current + 1) % photos.length)} aria-label="Next photo"><ChevronRight size={20} /></button>
              <span className="photo-counter">{activePhoto + 1} / {photos.length}</span>
            </>
          )}
        </div>
        <div className="details-content">
          <span className="eyebrow">{pet.source === "shelter" ? "FROM A LOCAL SHELTER" : "REHOMING WITH CARE"}</span>
          <h2 id="pet-detail-title">{pet.name}</h2>
          <p className="details-meta">{pet.breed} · {ageLabel(pet.ageMonths)} · {pet.city}</p>
          <p className="details-description">{pet.description}</p>
          <div className="contact-box">
            <div className="contact-heading"><ShieldCheck size={17} /><span>Contact {pet.source === "shelter" ? "the shelter" : "the pet's person"}</span></div>
            <strong>{pet.contact.name}</strong>
            {pet.contact.address && <span>{pet.contact.address}</span>}
            <a href={`tel:${pet.contact.phone.replace(/[^\d+]/g, "")}`}>Call {pet.contact.phone}</a>
          </div>
          <button className={`button ${saved ? "button-saved" : "button-outline"} details-save`} onClick={onFavorite}>
            <Heart size={16} fill={saved ? "currentColor" : "none"} /> {saved ? "Saved" : "Save this pet"}
          </button>
        </div>
      </section>
    </div>
  );
}

export default App;
