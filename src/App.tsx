import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Heart,
  LogIn,
  MapPin,
  MessageCircle,
  PawPrint,
  Plus,
  Search,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { api, type AccountType, type CommunityPost, type CurrentUser, type Pet } from "./api";

type Page = "home" | "shelter" | "gift" | "community";
type AuthMode = "login" | "register";
type PetFilters = {
  search: string;
  city: string;
  species: string;
  age: string;
};

const fallbackImages: Record<Pet["species"], string> = {
  Dog: "https://images.unsplash.com/photo-1552053831-71594a27632d?auto=format&fit=crop&w=900&q=85",
  Cat: "https://images.unsplash.com/photo-1573865526739-10659fec78a5?auto=format&fit=crop&w=900&q=85",
  Rabbit: "https://images.unsplash.com/photo-1585110396000-c9ffd4e4b308?auto=format&fit=crop&w=900&q=85",
  Other: "https://images.unsplash.com/photo-1537151608828-ea2b11777ee8?auto=format&fit=crop&w=900&q=85",
};

function ageLabel(months: number) {
  if (months < 12) return `${months} months`;
  const years = Math.floor(months / 12);
  const extraMonths = months % 12;
  return extraMonths ? `${years} yr ${extraMonths} mo` : `${years} ${years === 1 ? "year" : "years"}`;
}

function ageRange(value: string) {
  if (value === "Under 1 year") return { minAgeMonths: 0, maxAgeMonths: 11 };
  if (value === "1–3 years") return { minAgeMonths: 12, maxAgeMonths: 36 };
  if (value === "3+ years") return { minAgeMonths: 37 };
  return {};
}

function App() {
  const [page, setPage] = useState<Page>("home");
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [pets, setPets] = useState<Pet[]>([]);
  const [suggestions, setSuggestions] = useState<Pet[]>([]);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [filters, setFilters] = useState<PetFilters>({
    search: "",
    city: "",
    species: "All pets",
    age: "Any age",
  });
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const [petFormOpen, setPetFormOpen] = useState(false);
  const [selectedPet, setSelectedPet] = useState<Pet | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [loadingPets, setLoadingPets] = useState(true);

  const openAuth = (mode: AuthMode) => {
    setError("");
    setAuthMode(mode);
  };
  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  };
  const changePage = (next: Page) => {
    setPage(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  useEffect(() => {
    void api<{ user: CurrentUser | null }>("/auth/me")
      .then(({ user: currentUser }) => setUser(currentUser))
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
    for (const [key, value] of Object.entries(ageRange(filters.age))) {
      query.set(key, String(value));
    }
    return query.toString();
  }, [page, filters]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoadingPets(true);
      void api<{ pets: Pet[] }>(`/pets${queryString ? `?${queryString}` : ""}`)
        .then(({ pets: nextPets }) => {
          if (active) setPets(nextPets);
        })
        .catch((cause: unknown) => {
          if (active) setError(cause instanceof Error ? cause.message : "Could not load pets.");
        })
        .finally(() => {
          if (active) setLoadingPets(false);
        });
    }, 140);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [queryString]);

  useEffect(() => {
    void api<{ pets: Pet[] }>("/pets/suggestions")
      .then(({ pets: nextPets }) => setSuggestions(nextPets))
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load suggestions."));
  }, []);

  useEffect(() => {
    void api<{ posts: CommunityPost[] }>("/community/posts")
      .then(({ posts: nextPosts }) => setPosts(nextPosts))
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load community posts."));
  }, [user?.id]);

  useEffect(() => {
    if (!user) {
      setFavorites(new Set());
      return;
    }
    void api<{ petIds: string[] }>("/favorites")
      .then(({ petIds }) => setFavorites(new Set(petIds)))
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load saved pets."));
  }, [user?.id]);

  const updateFilters = (partial: Partial<PetFilters>) =>
    setFilters((current) => ({ ...current, ...partial }));

  const onAuthenticated = (currentUser: CurrentUser, mode: AuthMode) => {
    setUser(currentUser);
    setAuthMode(null);
    setError("");
    notify(mode === "register" ? "Welcome to Raining Cats & Dogs!" : "You're signed in.");
    if (mode === "register" && currentUser.accountType === "personal") setPetFormOpen(true);
  };

  const logout = async () => {
    try {
      await api<void>("/auth/logout", { method: "POST" });
      setUser(null);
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
      void api<{ pets: Pet[] }>("/pets/suggestions").then(({ pets: next }) => setSuggestions(next));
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

  const addPet = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = {
      name: String(data.get("name")),
      species: String(data.get("species")),
      breed: String(data.get("breed")),
      ageMonths: Number(data.get("ageMonths")),
      city: String(data.get("city")),
      description: String(data.get("description")),
      imageUrl: String(data.get("imageUrl") ?? ""),
    };
    try {
      await api<{ pet: Pet }>("/pets", { method: "POST", body: JSON.stringify(payload) });
      setPetFormOpen(false);
      form.reset();
      changePage(user?.accountType === "shelter" ? "shelter" : "gift");
      notify("Your pet listing is live.");
      setFilters((current) => ({ ...current, search: "", city: "", species: "All pets", age: "Any age" }));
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
      await refreshPosts();
      notify("Your post is live.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not publish the post.");
    }
  };

  async function refreshPosts() {
    const { posts: nextPosts } = await api<{ posts: CommunityPost[] }>("/community/posts");
    setPosts(nextPosts);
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
      await refreshPosts();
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
      await refreshPosts();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update the post.");
    }
  };

  const handleAddPet = () => {
    if (!user) {
      openAuth("register");
      return;
    }
    setPetFormOpen(true);
  };

  const pageTitle =
    page === "shelter" ? "Shelter pets" : page === "gift" ? "Pets looking for a new home" : "Pets near you";

  return (
    <div className="app-shell">
      <header className="site-header">
        <button className="brand" onClick={() => changePage("home")} aria-label="Raining Cats and Dogs home">
          <span className="brand-mark"><PawPrint size={21} /></span>
          <span>raining cats <i>&</i> dogs</span>
        </button>
        <nav className="main-nav" aria-label="Main navigation">
          <button className={page === "home" || page === "shelter" ? "active" : ""} onClick={() => changePage("shelter")}>Adopt</button>
          <button className={page === "gift" ? "active" : ""} onClick={() => changePage("gift")}>Rehoming</button>
          <button className={page === "community" ? "active" : ""} onClick={() => changePage("community")}>Community</button>
        </nav>
        <div className="header-actions">
          {user ? (
            <>
              <span className="account-greeting">Hi, {user.firstName}</span>
              <button className="button button-outline" onClick={handleAddPet}><Plus size={16} /> Add a pet</button>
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
                <h1>A good home starts with <em>hello.</em></h1>
                <p>Meet pets from local shelters and caring people finding them a new home.</p>
                <form className="search-bar" onSubmit={(event) => { event.preventDefault(); changePage("shelter"); }}>
                  <label><Search size={17} /><input value={filters.search} onChange={(event) => updateFilters({ search: event.target.value })} placeholder="Name, breed, or city" aria-label="Search pets" /></label>
                  <label><MapPin size={17} /><input value={filters.city} onChange={(event) => updateFilters({ city: event.target.value })} placeholder="Any city" aria-label="Filter by city" /></label>
                  <button className="button button-primary" aria-label="Search"><ArrowRight size={17} /></button>
                </form>
              </div>
              <div className="hero-photo">
                <img src="https://images.unsplash.com/photo-1537151608828-ea2b11777ee8?auto=format&fit=crop&w=1000&q=85" alt="A dog ready to meet its new family" />
                <div className="hero-caption"><Heart size={16} fill="currentColor" /> A new friend is closer than you think.</div>
              </div>
            </section>
            <section className="content-section">
              <SectionHeading
                eyebrow="A LITTLE EXTRA LOVE"
                title="Waiting for their person"
                note="Suggestions are based on recent pet views and favorites."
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
              <label className="filter-select"><select value={filters.age} onChange={(event) => updateFilters({ age: event.target.value })} aria-label="Filter by age"><option>Any age</option><option>Under 1 year</option><option>1–3 years</option><option>3+ years</option></select><ChevronDown size={15} /></label>
              <span className="result-count">{pets.length} pets</span>
            </div>
            {loadingPets ? <p className="empty-note">Finding pets…</p> : pets.length ? (
              <PetGrid pets={pets} favorites={favorites} onFavorite={toggleFavorite} onSelect={openPet} />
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
            <div className="community-list">
              {posts.map((post) => (
                <CommunityCard
                  key={post.id}
                  post={post}
                  user={user}
                  onLogin={() => openAuth("login")}
                  onLike={() => void toggleLike(post)}
                  onComment={(event) => void addComment(event, post.id)}
                />
              ))}
              {!posts.length && <p className="empty-note">No discussions yet. Start the first one.</p>}
            </div>
          </section>
        )}
      </main>

      <footer className="site-footer">
        <span><PawPrint size={16} /> Raining Cats & Dogs</span>
        <span>Helping good pets find good people.</span>
        <a href="/api/docs" target="_blank" rel="noreferrer">API documentation</a>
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
  note: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="section-heading">
      <div>
        <span className="eyebrow"><PawPrint size={13} /> {eyebrow}</span>
        <h2>{title}</h2>
        <p>{note}</p>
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
              <img src={pet.imageUrl || fallbackImages[pet.species]} alt={pet.name} loading="lazy" />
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
}: {
  post: CommunityPost;
  user: CurrentUser | null;
  onLogin: () => void;
  onLike: () => void;
  onComment: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <article className="community-post">
      <div className="post-byline">
        <span className="avatar">{post.author.name.slice(0, 1).toUpperCase()}</span>
        <span><strong>{post.author.name}</strong><small>{post.author.accountType === "shelter" ? "Shelter account" : "Community member"}</small></span>
        <time>{new Date(post.createdAt).toLocaleDateString()}</time>
      </div>
      <h3>{post.title}</h3>
      <p className="post-body">{post.body}</p>
      <div className="post-actions">
        <button className={post.likedByMe ? "liked" : ""} onClick={user ? onLike : onLogin} aria-pressed={post.likedByMe}>
          <Heart size={16} fill={post.likedByMe ? "currentColor" : "none"} /> {post.likeCount} likes
        </button>
        <span><MessageCircle size={16} /> {post.comments.length} comments</span>
      </div>
      {post.comments.map((comment) => (
        <div className="comment" key={comment.id}><strong>{comment.author}</strong><span>{comment.body}</span></div>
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
              <div className="form-row">
                <label>First name<input name="firstName" required maxLength={80} autoComplete="given-name" /></label>
                <label>Last name<input name="lastName" required maxLength={80} autoComplete="family-name" /></label>
              </div>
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
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="form-modal pet-form-modal" role="dialog" aria-modal="true" aria-labelledby="pet-form-title">
        <button className="modal-close" onClick={onClose} aria-label="Close"><X size={19} /></button>
        <span className="modal-mark"><PawPrint size={19} /></span>
        <span className="eyebrow">{user.accountType === "shelter" ? "SHELTER LISTING" : "A NEW HOME AWAITS"}</span>
        <h2 id="pet-form-title">{user.accountType === "shelter" ? "Add a shelter pet" : "Post a pet for rehoming"}</h2>
        <p className="modal-intro">Your contact {user.accountType === "shelter" ? "shelter phone and address" : "phone number"} will be shown on this listing.</p>
        <form className="auth-form" onSubmit={onSubmit}>
          <div className="form-row">
            <label>Pet name<input name="name" required maxLength={80} /></label>
            <label>Pet type<select name="species" required><option>Dog</option><option>Cat</option><option>Rabbit</option><option>Other</option></select></label>
          </div>
          <div className="form-row">
            <label>Breed<input name="breed" required maxLength={100} /></label>
            <label>Age in months<input name="ageMonths" type="number" min="0" max="1200" required /></label>
          </div>
          <label>City<input name="city" required maxLength={100} defaultValue={user.city} /></label>
          <label>Photo URL <span className="optional">(optional)</span><input name="imageUrl" type="url" maxLength={2000} placeholder="https://…" /></label>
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
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="pet-details-modal" role="dialog" aria-modal="true" aria-labelledby="pet-detail-title">
        <button className="modal-close" onClick={onClose} aria-label="Close pet details"><X size={19} /></button>
        <img className="details-photo" src={pet.imageUrl || fallbackImages[pet.species]} alt={pet.name} />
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
