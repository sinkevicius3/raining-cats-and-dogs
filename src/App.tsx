import { useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Check,
  ChevronDown,
  Clock3,
  Database,
  Heart,
  MapPin,
  Menu,
  MessageCircle,
  PawPrint,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";

type Page = "home" | "shelters" | "rehoming" | "community" | "model";
type PetSource = "Shelter" | "Community";
type Pet = {
  id: string;
  name: string;
  species: "Dog" | "Cat" | "Rabbit";
  breed: string;
  ageMonths: number;
  ageLabel: string;
  city: string;
  source: PetSource;
  image: string;
  summary: string;
  views: number;
  favorites: number;
  contactName: string;
  contactDetail: string;
  badge?: string;
};
type CommunityPost = {
  id: number;
  author: string;
  initials: string;
  role: string;
  time: string;
  title: string;
  body: string;
  likes: number;
  comments: string[];
  color: string;
};

const photo = (id: string, width = 900) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`;

const pets: Pet[] = [
  {
    id: "poppy",
    name: "Poppy",
    species: "Dog",
    breed: "Golden retriever mix",
    ageMonths: 18,
    ageLabel: "1.5 years",
    city: "Vilnius",
    source: "Shelter",
    image: photo("photo-1552053831-71594a27632d"),
    summary:
      "A sunny, gentle soul who thinks every walk is the best walk. Poppy is learning her leash manners and already knows how to make a whole room smile.",
    views: 21,
    favorites: 2,
    contactName: "Rūta at Tails & Trails",
    contactDetail: "Tails & Trails Shelter",
    badge: "Needs a little love",
  },
  {
    id: "miso",
    name: "Miso",
    species: "Cat",
    breed: "Tabby",
    ageMonths: 9,
    ageLabel: "9 months",
    city: "Kaunas",
    source: "Community",
    image: photo("photo-1573865526739-10659fec78a5"),
    summary:
      "Curious, chatty, and very serious about lap time. Miso is looking for a calm home where she can settle in and be your tiny shadow.",
    views: 34,
    favorites: 4,
    contactName: "Eglė",
    contactDetail: "Rehoming with a caring family",
  },
  {
    id: "juniper",
    name: "Juniper",
    species: "Dog",
    breed: "Whippet mix",
    ageMonths: 30,
    ageLabel: "2.5 years",
    city: "Vilnius",
    source: "Shelter",
    image: photo("photo-1518717758536-85ae29035b6d"),
    summary:
      "A soft-hearted couch enthusiast with a playful streak. Juniper would love a home with a cozy spot in the sun and a person to call her own.",
    views: 18,
    favorites: 1,
    contactName: "Mantas at Homeward Bound",
    contactDetail: "Homeward Bound Shelter",
    badge: "Overlooked friend",
  },
  {
    id: "teddy",
    name: "Teddy",
    species: "Rabbit",
    breed: "Lop-eared rabbit",
    ageMonths: 14,
    ageLabel: "1 year",
    city: "Klaipėda",
    source: "Community",
    image: photo("photo-1585110396000-c9ffd4e4b308"),
    summary:
      "A sweet, quiet companion who loves fresh greens and a bit of room to explore. Teddy is litter-trained and used to gentle handling.",
    views: 11,
    favorites: 0,
    contactName: "Austėja",
    contactDetail: "Rehoming with a caring family",
    badge: "New to the board",
  },
  {
    id: "olive",
    name: "Olive",
    species: "Cat",
    breed: "Domestic shorthair",
    ageMonths: 42,
    ageLabel: "3.5 years",
    city: "Šiauliai",
    source: "Shelter",
    image: photo("photo-1514888286974-6c03e2ca1dba"),
    summary:
      "Olive is a calm little observer who warms up with a slow blink and a sunny windowsill. She'd make a lovely companion in a quieter home.",
    views: 28,
    favorites: 3,
    contactName: "Ieva at Whisker Way",
    contactDetail: "Whisker Way Shelter",
  },
  {
    id: "benny",
    name: "Benny",
    species: "Dog",
    breed: "Terrier mix",
    ageMonths: 7,
    ageLabel: "7 months",
    city: "Kaunas",
    source: "Shelter",
    image: photo("photo-1583337130417-3346a1be7dee"),
    summary:
      "Benny brings puppy energy, a lot of curiosity, and an impressive collection of squeaky toys. He's ready to learn all about family life.",
    views: 42,
    favorites: 8,
    contactName: "Rūta at Tails & Trails",
    contactDetail: "Tails & Trails Shelter",
  },
  {
    id: "suki",
    name: "Suki",
    species: "Cat",
    breed: "Calico",
    ageMonths: 24,
    ageLabel: "2 years",
    city: "Vilnius",
    source: "Community",
    image: photo("photo-1495360010541-f48722b34f7d"),
    summary:
      "A bright, affectionate cat who likes a little playtime followed by a very long nap. Suki is being rehomed with her favorite blanket.",
    views: 16,
    favorites: 1,
    contactName: "Lukas",
    contactDetail: "Rehoming with a caring family",
  },
  {
    id: "milo",
    name: "Milo",
    species: "Dog",
    breed: "Mixed breed",
    ageMonths: 60,
    ageLabel: "5 years",
    city: "Panevėžys",
    source: "Shelter",
    image: photo("photo-1517423440428-a5a00ad493e8"),
    summary:
      "Milo is a steady, friendly companion who enjoys easy strolls and being near his people. He's happiest when life is kind and unhurried.",
    views: 9,
    favorites: 0,
    contactName: "Tomas at Second Chance",
    contactDetail: "Second Chance Shelter",
    badge: "Needs a little love",
  },
];

const startingPosts: CommunityPost[] = [
  {
    id: 1,
    author: "Gabija M.",
    initials: "GM",
    role: "Cat parent · 2 years",
    time: "2 hours ago",
    title: "Any tips for helping a kitten settle in?",
    body:
      "We brought home our little rescue yesterday and she's still hiding under the sofa. I know it takes time, but what helped your cats feel safe in a new place?",
    likes: 18,
    comments: [
      "Give her one quiet room to start with, and let her come to you. A worn T-shirt nearby can help too. — Monika",
      "Treats just outside the hiding spot worked wonders for ours. You're doing great by giving her time! — Paulius",
    ],
    color: "lavender",
  },
  {
    id: 2,
    author: "Dovydas K.",
    initials: "DK",
    role: "Dog dad · 6 months",
    time: "Yesterday",
    title: "Our first week with a shelter dog 🐾",
    body:
      "One week with Nala and we're already a little family. The decompression rule was so helpful — slower walks, no visitors, and lots of naps.",
    likes: 32,
    comments: ["This made my day. Give Nala a little hello from us! — Gabija"],
    color: "peach",
  },
];

const navItems: { id: Page; label: string }[] = [
  { id: "shelters", label: "Shelter pets" },
  { id: "rehoming", label: "Rehoming" },
  { id: "community", label: "Community" },
];

const collectionCards = [
  {
    name: "users",
    icon: "01",
    description: "People and account details",
    fields: ["firstName · string", "email · unique", "city · string", "passwordHash · private"],
    refs: ["_id → favorites.userId", "_id → comments.authorId"],
    tone: "mint",
  },
  {
    name: "shelters",
    icon: "02",
    description: "Verified shelter profiles",
    fields: ["name · string", "city · string", "memberIds · ObjectId[]", "verified · boolean"],
    refs: ["memberIds → users._id", "_id → petListings.shelterId"],
    tone: "blue",
  },
  {
    name: "petListings",
    icon: "03",
    description: "One collection for every pet",
    fields: ["name · string", "source · shelter | user", "ageMonths · number", "photos · embedded[]"],
    refs: ["shelterId → shelters._id", "ownerUserId → users._id"],
    tone: "peach",
  },
  {
    name: "favorites",
    icon: "04",
    description: "A user's saved pets",
    fields: ["userId · ObjectId", "petId · ObjectId", "createdAt · date", "unique(userId, petId)"],
    refs: ["userId → users._id", "petId → petListings._id"],
    tone: "rose",
  },
  {
    name: "adoptionApplications",
    icon: "05",
    description: "Adoption interest and progress",
    fields: ["applicantId · ObjectId", "petId · ObjectId", "status · enum", "history · embedded[]"],
    refs: ["applicantId → users._id", "petId → petListings._id"],
    tone: "blue",
  },
  {
    name: "communityPosts",
    icon: "06",
    description: "Advice, stories, and questions",
    fields: ["authorId · ObjectId", "title · string", "body · string", "tags · string[]"],
    refs: ["authorId → users._id", "_id → comments.postId"],
    tone: "mint",
  },
  {
    name: "comments",
    icon: "07",
    description: "Replies stay easy to paginate",
    fields: ["postId · ObjectId", "authorId · ObjectId", "body · string", "parentCommentId · optional"],
    refs: ["postId → communityPosts._id", "authorId → users._id"],
    tone: "peach",
  },
  {
    name: "postLikes",
    icon: "08",
    description: "One like per person and post",
    fields: ["userId · ObjectId", "postId · ObjectId", "createdAt · date", "unique(userId, postId)"],
    refs: ["userId → users._id", "postId → communityPosts._id"],
    tone: "rose",
  },
  {
    name: "conversations",
    icon: "09",
    description: "Private pet enquiry threads",
    fields: ["participantIds · ObjectId[]", "petId · optional", "updatedAt · date", "messages · separate collection"],
    refs: ["participantIds → users._id", "petId → petListings._id"],
    tone: "blue",
  },
  {
    name: "messages",
    icon: "10",
    description: "Paginated conversation messages",
    fields: ["conversationId · ObjectId", "senderId · ObjectId", "body · string", "createdAt · date"],
    refs: ["conversationId → conversations._id", "senderId → users._id"],
    tone: "mint",
  },
  {
    name: "analyticsOutbox",
    icon: "11",
    description: "Reliable events for ClickHouse",
    fields: ["eventId · string", "eventName · string", "targetId · ObjectId", "deliveryState · enum"],
    refs: ["worker forwards events → ClickHouse"],
    tone: "peach",
  },
];

function App() {
  const [page, setPage] = useState<Page>("home");
  const [search, setSearch] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [speciesFilter, setSpeciesFilter] = useState("All pets");
  const [ageFilter, setAgeFilter] = useState("Any age");
  const [favorites, setFavorites] = useState<Set<string>>(new Set(["olive"]));
  const [selectedPet, setSelectedPet] = useState<Pet | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [posts, setPosts] = useState(startingPosts);
  const [likedPosts, setLikedPosts] = useState<Set<number>>(new Set());
  const [activeComment, setActiveComment] = useState<number | null>(null);
  const [commentText, setCommentText] = useState("");
  const [newPost, setNewPost] = useState("");
  const [toast, setToast] = useState("");

  const orderedPets = useMemo(
    () =>
      [...pets].sort(
        (a, b) =>
          a.views +
          a.favorites * 3 -
          (b.views + b.favorites * 3),
      ),
    [],
  );
  const visiblePets = useMemo(
    () =>
      pets.filter((pet) => {
        const matchesPage =
          page === "shelters"
            ? pet.source === "Shelter"
            : page === "rehoming"
              ? pet.source === "Community"
              : true;
        const term = search.trim().toLowerCase();
        const matchesSearch =
          !term ||
          [pet.name, pet.breed, pet.city].some((value) =>
            value.toLowerCase().includes(term),
          );
        const matchesCity =
          !cityFilter ||
          pet.city.toLowerCase().includes(cityFilter.toLowerCase());
        const matchesSpecies =
          speciesFilter === "All pets" ||
          (speciesFilter === "Small pets"
            ? pet.species === "Rabbit"
            : pet.species === speciesFilter.slice(0, -1));
        const matchesAge =
          ageFilter === "Any age" ||
          (ageFilter === "Under 1 year" && pet.ageMonths < 12) ||
          (ageFilter === "1–3 years" && pet.ageMonths >= 12 && pet.ageMonths <= 36) ||
          (ageFilter === "3+ years" && pet.ageMonths > 36);
        return matchesPage && matchesSearch && matchesCity && matchesSpecies && matchesAge;
      }),
    [page, search, cityFilter, speciesFilter, ageFilter],
  );

  const navigate = (nextPage: Page) => {
    setPage(nextPage);
    setMobileMenuOpen(false);
    if (nextPage === "shelters" || nextPage === "rehoming") {
      setSearch("");
      setCityFilter("");
      setSpeciesFilter("All pets");
      setAgeFilter("Any age");
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleFavorite = (id: string) => {
    setFavorites((current) => {
      const updated = new Set(current);
      if (updated.has(id)) updated.delete(id);
      else updated.add(id);
      return updated;
    });
  };

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  };

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage("shelters");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submitPost = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newPost.trim()) return;
    const post: CommunityPost = {
      id: Date.now(),
      author: "You",
      initials: "Y",
      role: "Community member",
      time: "Just now",
      title: newPost.trim(),
      body: "Your post is live. The GoodHood community is here to help.",
      likes: 0,
      comments: [],
      color: "mint",
    };
    setPosts((current) => [post, ...current]);
    setNewPost("");
    showToast("Your post is up. Thanks for being here!");
  };

  const submitComment = (event: FormEvent<HTMLFormElement>, postId: number) => {
    event.preventDefault();
    if (!commentText.trim()) return;
    setPosts((current) =>
      current.map((post) =>
        post.id === postId
          ? { ...post, comments: [...post.comments, `${commentText.trim()} — You`] }
          : post,
      ),
    );
    setCommentText("");
    setActiveComment(null);
  };

  return (
    <div className="app-shell">
      <header className="site-header">
        <button className="brand" onClick={() => navigate("home")} aria-label="GoodHood home">
          <span className="brand-mark"><PawPrint size={21} strokeWidth={2.2} /></span>
          <span>goodhood<span className="brand-period">.</span></span>
        </button>

        <nav className={`main-nav ${mobileMenuOpen ? "is-open" : ""}`} aria-label="Main navigation">
          {navItems.map((item) => (
            <button
              key={item.id}
              className={`nav-link ${page === item.id ? "active" : ""}`}
              onClick={() => navigate(item.id)}
            >
              {item.label}
            </button>
          ))}
          <button
            className={`nav-link model-nav ${page === "model" ? "active" : ""}`}
            onClick={() => navigate("model")}
          >
            <Database size={15} /> Data model
          </button>
        </nav>

        <div className="header-actions">
          <button className="saved-link" onClick={() => showToast(`${favorites.size} pet${favorites.size === 1 ? "" : "s"} saved for later`)}>
            <Heart size={17} /> <span>Saved</span>
            <span className="saved-count">{favorites.size}</span>
          </button>
          <button className="header-cta" onClick={() => navigate("rehoming")}>
            Find a home <ArrowUpRight size={16} />
          </button>
          <button
            className="mobile-menu-button"
            onClick={() => setMobileMenuOpen((open) => !open)}
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          >
            {mobileMenuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
      </header>

      <main>
        {page === "home" && (
          <HomePage
            orderedPets={orderedPets}
            favorites={favorites}
            onFavorite={toggleFavorite}
            onSelect={setSelectedPet}
            onNavigate={navigate}
            onSearch={submitSearch}
            cityFilter={cityFilter}
            onCityChange={setCityFilter}
            speciesFilter={speciesFilter}
            onSpeciesChange={setSpeciesFilter}
          />
        )}
        {(page === "shelters" || page === "rehoming") && (
          <BrowsePage
            page={page}
            pets={visiblePets}
            search={search}
            onSearch={setSearch}
            cityFilter={cityFilter}
            onCityChange={setCityFilter}
            speciesFilter={speciesFilter}
            onSpeciesChange={setSpeciesFilter}
            ageFilter={ageFilter}
            onAgeChange={setAgeFilter}
            favorites={favorites}
            onFavorite={toggleFavorite}
            onSelect={setSelectedPet}
            onNavigate={navigate}
          />
        )}
        {page === "community" && (
          <CommunityPage
            posts={posts}
            likedPosts={likedPosts}
            onLike={(id) =>
              setLikedPosts((current) => {
                const updated = new Set(current);
                updated.has(id) ? updated.delete(id) : updated.add(id);
                return updated;
              })
            }
            newPost={newPost}
            onNewPost={setNewPost}
            onSubmitPost={submitPost}
            activeComment={activeComment}
            onCommentToggle={(id) => setActiveComment(activeComment === id ? null : id)}
            commentText={commentText}
            onCommentText={setCommentText}
            onSubmitComment={submitComment}
          />
        )}
        {page === "model" && <DataModelPage />}
      </main>

      <footer className="site-footer">
        <button className="footer-brand" onClick={() => navigate("home")}>
          <PawPrint size={17} /> goodhood<span>.</span>
        </button>
        <p>Good people. Good pets. Better together.</p>
        <button className="footer-model" onClick={() => navigate("model")}>
          Built around a thoughtful data model <ArrowUpRight size={14} />
        </button>
      </footer>

      {selectedPet && (
        <PetModal
          pet={selectedPet}
          isFavorite={favorites.has(selectedPet.id)}
          onFavorite={() => toggleFavorite(selectedPet.id)}
          onClose={() => setSelectedPet(null)}
          onAsk={() => showToast(`Your enquiry about ${selectedPet.name} is ready to send`)}
        />
      )}
      {toast && <div className="toast"><Check size={17} /> {toast}</div>}
    </div>
  );
}

type PetCardsProps = {
  pets: Pet[];
  favorites: Set<string>;
  onFavorite: (id: string) => void;
  onSelect: (pet: Pet) => void;
};

function PetCards({ pets: cardPets, favorites, onFavorite, onSelect }: PetCardsProps) {
  return (
    <div className="pet-grid">
      {cardPets.map((pet) => (
        <article className="pet-card" key={pet.id}>
          <div className="pet-image-wrap">
            <button className="pet-image-button" onClick={() => onSelect(pet)} aria-label={`View ${pet.name}`}>
              <img src={pet.image} alt={`${pet.name}, a ${pet.breed}`} loading="lazy" />
            </button>
            {pet.badge && <span className="pet-badge"><Sparkles size={12} /> {pet.badge}</span>}
            <button
              className={`favorite-button ${favorites.has(pet.id) ? "is-favorite" : ""}`}
              onClick={() => onFavorite(pet.id)}
              aria-label={favorites.has(pet.id) ? `Remove ${pet.name} from saved pets` : `Save ${pet.name}`}
              aria-pressed={favorites.has(pet.id)}
            >
              <Heart size={18} fill={favorites.has(pet.id) ? "currentColor" : "none"} />
            </button>
          </div>
          <button className="pet-card-info" onClick={() => onSelect(pet)}>
            <span className="pet-card-title">
              <strong>{pet.name}</strong>
              <span className="pet-type">{pet.species}</span>
            </span>
            <span className="pet-breed">{pet.breed} · {pet.ageLabel}</span>
            <span className="pet-location"><MapPin size={14} /> {pet.city} <span className="location-dot">·</span> {pet.source === "Shelter" ? "Shelter" : "Rehoming"}</span>
          </button>
        </article>
      ))}
    </div>
  );
}

type HomePageProps = Omit<PetCardsProps, "pets"> & {
  orderedPets: Pet[];
  onNavigate: (page: Page) => void;
  onSearch: (event: FormEvent<HTMLFormElement>) => void;
  cityFilter: string;
  onCityChange: (city: string) => void;
  speciesFilter: string;
  onSpeciesChange: (species: string) => void;
};

function HomePage({
  orderedPets,
  favorites,
  onFavorite,
  onSelect,
  onNavigate,
  onSearch,
  cityFilter,
  onCityChange,
  speciesFilter,
  onSpeciesChange,
}: HomePageProps) {
  return (
    <>
      <section className="hero-section">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-star">✳</span> THE GOOD KIND OF FOUND</div>
          <h1>Find your kind<br />of <em>wonderful.</em></h1>
          <p className="hero-description">
            A little more love in the world starts with one good match. Meet
            pets looking for a place to call home.
          </p>
          <form className="hero-search" onSubmit={onSearch}>
            <label className="search-field">
              <MapPin size={18} />
              <span className="search-field-content">
                <span className="search-label">I’m looking around</span>
                <input
                  aria-label="City"
                  placeholder="Any city"
                  value={cityFilter}
                  onChange={(event) => onCityChange(event.target.value)}
                />
              </span>
            </label>
            <span className="search-divider" />
            <label className="search-field search-kind">
              <PawPrint size={18} />
              <span className="search-field-content">
                <span className="search-label">A friend like</span>
                <select
                  aria-label="Pet type"
                  value={speciesFilter}
                  onChange={(event) => onSpeciesChange(event.target.value)}
                >
                  <option>All pets</option>
                  <option>Dogs</option>
                  <option>Cats</option>
                  <option>Small pets</option>
                </select>
              </span>
              <ChevronDown size={14} className="select-chevron" />
            </label>
            <button className="search-submit" aria-label="Search pets"><Search size={19} /></button>
          </form>
          <div className="hero-note">
            <span className="avatar-stack">
              <img src={photo("photo-1534528741775-53994a69daeb", 80)} alt="" />
              <img src={photo("photo-1500648767791-00dcc994a43e", 80)} alt="" />
              <img src={photo("photo-1531123897727-8f129e1688ce", 80)} alt="" />
            </span>
            <span><strong>Good humans, doing good.</strong><br />Every pet deserves their person.</span>
          </div>
        </div>
        <div className="hero-visual">
          <img
            className="hero-image"
            src={photo("photo-1537151608828-ea2b11777ee8", 1200)}
            alt="A happy dog enjoying a walk outside"
          />
          <div className="hero-image-overlay" />
          <div className="hero-photo-caption">
            <span className="caption-heart"><Heart size={15} fill="currentColor" /></span>
            <span><strong>One small yes.</strong><br />A lifetime of good mornings.</span>
          </div>
          <div className="hero-sticker"><PawPrint size={20} /><span>LOVE<br />LIVES HERE</span></div>
          <span className="hero-image-index">01 <span /> 04</span>
        </div>
      </section>

      <section className="trust-strip">
        <div className="trust-item"><ShieldCheck size={19} /><span>Thoughtful, verified shelters</span></div>
        <span className="trust-separator" />
        <div className="trust-item"><Heart size={18} /><span>Kind rehoming, made easier</span></div>
        <span className="trust-separator" />
        <div className="trust-item"><MessageCircle size={18} /><span>A community that gets it</span></div>
      </section>

      <section className="home-section suggestions-section">
        <div className="section-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-star">✳</span> A LITTLE EXTRA LOVE</div>
            <h2>Waiting for <em>their person.</em></h2>
            <p className="section-description">These lovely faces haven’t had as many visits yet. Maybe one is meant for you?</p>
          </div>
          <button className="text-link" onClick={() => onNavigate("shelters")}>Meet all the pets <ArrowRight size={16} /></button>
        </div>
        <PetCards
          pets={orderedPets.slice(0, 4)}
          favorites={favorites}
          onFavorite={onFavorite}
          onSelect={onSelect}
        />
        <button className="mobile-all-pets" onClick={() => onNavigate("shelters")}>Meet all the pets <ArrowRight size={16} /></button>
      </section>

      <section className="community-banner">
        <div className="banner-art"><div className="banner-sun" /><img src={photo("photo-1548199973-03cce0bbc87b", 760)} alt="Two dogs sitting together" /></div>
        <div className="banner-copy">
          <div className="eyebrow"><span className="eyebrow-star">✳</span> YOU’RE AMONG FRIENDS</div>
          <h2>Good pets.<br /><em>Good people.</em></h2>
          <p>Ask the questions, share the little wins, and learn from people who love their animals as much as you do.</p>
          <button className="dark-button" onClick={() => onNavigate("community")}>Come say hello <ArrowRight size={16} /></button>
        </div>
        <span className="banner-doodle">good things<br />grow together <ArrowDownRight size={20} /></span>
      </section>

      <section className="closing-note">
        <PawPrint size={17} />
        <p>Every good story starts with <em>hello.</em></p>
        <button onClick={() => onNavigate("shelters")}>Find yours <ArrowUpRight size={15} /></button>
      </section>
    </>
  );
}

type BrowsePageProps = PetCardsProps & {
  page: "shelters" | "rehoming";
  search: string;
  onSearch: (value: string) => void;
  cityFilter: string;
  onCityChange: (value: string) => void;
  speciesFilter: string;
  onSpeciesChange: (value: string) => void;
  ageFilter: string;
  onAgeChange: (value: string) => void;
  onNavigate: (page: Page) => void;
};

function BrowsePage({
  page,
  pets: browsePets,
  search,
  onSearch,
  cityFilter,
  onCityChange,
  speciesFilter,
  onSpeciesChange,
  ageFilter,
  onAgeChange,
  favorites,
  onFavorite,
  onSelect,
  onNavigate,
}: BrowsePageProps) {
  const isShelter = page === "shelters";
  return (
    <section className="browse-page">
      <div className="browse-intro">
        <div className="eyebrow"><span className="eyebrow-star">✳</span> {isShelter ? "SHELTER SPOTLIGHT" : "A KINDER WAY TO REHOME"}</div>
        <h1>{isShelter ? <>Meet your new<br /><em>best friend.</em></> : <>A new chapter,<br /><em>together.</em></>}</h1>
        <p>{isShelter
          ? "Every one of these lovely faces is ready for a place to belong. Take your time — the right one is here."
          : "Sometimes life changes. Find a loving next home for a pet, or meet a friend whose story is ready for a new beginning."}</p>
        <div className="browse-stats"><span><strong>{browsePets.length}</strong> good souls to meet</span><span className="stat-divider" /><span><ShieldCheck size={16} /> People-first, always</span></div>
        <div className="browse-scribble">your next<br />hello is here <ArrowDownRight size={19} /></div>
      </div>
      <div className="browse-content">
        <div className="filter-toolbar">
          <label className="filter-search">
            <Search size={17} />
            <input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Name, breed, or city" aria-label="Search by name, breed, or city" />
          </label>
          <label className="filter-select">
            <MapPin size={16} />
            <input value={cityFilter} onChange={(event) => onCityChange(event.target.value)} placeholder="Any city" aria-label="Filter by city" />
          </label>
          <label className="filter-select">
            <SlidersHorizontal size={16} />
            <select value={speciesFilter} onChange={(event) => onSpeciesChange(event.target.value)} aria-label="Filter by pet type">
              <option>All pets</option><option>Dogs</option><option>Cats</option><option>Small pets</option>
            </select>
            <ChevronDown size={14} />
          </label>
          <label className="filter-select age-filter">
            <select value={ageFilter} onChange={(event) => onAgeChange(event.target.value)} aria-label="Filter by age range">
              <option>Any age</option><option>Under 1 year</option><option>1–3 years</option><option>3+ years</option>
            </select>
            <ChevronDown size={14} />
          </label>
          <span className="results-count">{browsePets.length} friends</span>
        </div>
        {browsePets.length > 0 ? (
          <PetCards pets={browsePets} favorites={favorites} onFavorite={onFavorite} onSelect={onSelect} />
        ) : (
          <div className="empty-state">
            <span className="empty-paw"><PawPrint size={27} /></span>
            <h3>No new friends just yet.</h3>
            <p>Try a different city or pet type — your match may be just around the corner.</p>
            <button className="dark-button" onClick={() => { onSearch(""); onCityChange(""); onSpeciesChange("All pets"); onAgeChange("Any age"); }}>Clear filters <X size={15} /></button>
          </div>
        )}
        <div className="browse-bottom-note">
          <span><ShieldCheck size={17} /> Every hello starts with a conversation.</span>
          <button onClick={() => onNavigate(isShelter ? "rehoming" : "shelters")}>
            {isShelter ? "See pets being rehomed" : "Meet shelter pets"} <ArrowRight size={15} />
          </button>
        </div>
      </div>
    </section>
  );
}

type CommunityPageProps = {
  posts: CommunityPost[];
  likedPosts: Set<number>;
  onLike: (id: number) => void;
  newPost: string;
  onNewPost: (value: string) => void;
  onSubmitPost: (event: FormEvent<HTMLFormElement>) => void;
  activeComment: number | null;
  onCommentToggle: (id: number) => void;
  commentText: string;
  onCommentText: (value: string) => void;
  onSubmitComment: (event: FormEvent<HTMLFormElement>, id: number) => void;
};

function CommunityPage(props: CommunityPageProps) {
  const {
    posts,
    likedPosts,
    onLike,
    newPost,
    onNewPost,
    onSubmitPost,
    activeComment,
    onCommentToggle,
    commentText,
    onCommentText,
    onSubmitComment,
  } = props;
  return (
    <section className="community-page">
      <div className="community-heading">
        <div className="eyebrow"><span className="eyebrow-star">✳</span> THE GOODHOOD COMMUNITY</div>
        <h1>It takes a <em>village.</em></h1>
        <p>For the first-day questions, the little victories, and everything in between.</p>
      </div>
      <div className="community-layout">
        <div className="community-feed">
          <form className="post-composer" onSubmit={onSubmitPost}>
            <div className="composer-top">
              <span className="user-avatar">Y</span>
              <span><strong>Have something on your mind?</strong><small>Kind questions and stories welcome.</small></span>
            </div>
            <textarea
              value={newPost}
              onChange={(event) => onNewPost(event.target.value)}
              placeholder="Ask a question, share a little win..."
              aria-label="Write a community post"
              rows={3}
            />
            <div className="composer-footer">
              <span><ShieldCheck size={15} /> A kind space for every pet person</span>
              <button className="dark-button" disabled={!newPost.trim()}>Share with the community <Send size={14} /></button>
            </div>
          </form>
          <div className="feed-sort"><span>Happening in the community</span><button>Recent <ChevronDown size={14} /></button></div>
          {posts.map((post) => {
            const liked = likedPosts.has(post.id);
            return (
              <article className="community-post" key={post.id}>
                <div className="post-author">
                  <span className={`post-avatar ${post.color}`}>{post.initials}</span>
                  <span className="author-info"><strong>{post.author}</strong><small>{post.role}</small></span>
                  <span className="post-time"><Clock3 size={13} /> {post.time}</span>
                </div>
                <h2>{post.title}</h2>
                <p className="post-body">{post.body}</p>
                <div className="post-actions">
                  <button className={liked ? "liked" : ""} onClick={() => onLike(post.id)} aria-pressed={liked}>
                    <Heart size={17} fill={liked ? "currentColor" : "none"} /> {post.likes + (liked ? 1 : 0)} kind hearts
                  </button>
                  <button onClick={() => onCommentToggle(post.id)}><MessageCircle size={17} /> {post.comments.length} replies</button>
                  <button className="post-share" onClick={() => navigator.clipboard?.writeText(window.location.href)} aria-label="Copy post link"><ArrowUpRight size={16} /></button>
                </div>
                {post.comments.length > 0 && (
                  <div className="post-comments">
                    {post.comments.map((comment, index) => (
                      <p key={`${post.id}-${index}`}><span className="comment-dot" />{comment}</p>
                    ))}
                  </div>
                )}
                {activeComment === post.id && (
                  <form className="comment-form" onSubmit={(event) => onSubmitComment(event, post.id)}>
                    <input value={commentText} onChange={(event) => onCommentText(event.target.value)} placeholder="Write a thoughtful reply..." autoFocus aria-label="Write a reply" />
                    <button aria-label="Send reply" disabled={!commentText.trim()}><Send size={16} /></button>
                  </form>
                )}
              </article>
            );
          })}
        </div>
        <aside className="community-sidebar">
          <div className="sidebar-card welcome-card">
            <span className="sidebar-icon"><PawPrint size={20} /></span>
            <h3>A good place to land.</h3>
            <p>New to pet parenthood? You don’t have to figure it out alone.</p>
            <div className="sidebar-rule" />
            <div className="community-stat"><strong>1.2k</strong><span>kind humans here</span></div>
            <div className="community-stat"><strong>340</strong><span>good answers shared</span></div>
          </div>
          <div className="sidebar-card topic-card">
            <div className="topic-heading">This week’s good topics <Sparkles size={15} /></div>
            <button># first-week-wins <span>28</span></button>
            <button># gentle-training <span>16</span></button>
            <button># rescue-stories <span>12</span></button>
          </div>
          <div className="kind-reminder"><Heart size={16} /> Be kind. Every pet story is different.</div>
        </aside>
      </div>
    </section>
  );
}

function DataModelPage() {
  return (
    <section className="model-page">
      <div className="model-heading">
        <div className="eyebrow"><span className="eyebrow-star">✳</span> UNDER THE HOOD</div>
        <h1>A model built around<br /><em>real connections.</em></h1>
        <p>A visual map of the MongoDB collections behind GoodHood. Each card is a collection; the colored reference chips show how documents connect by <code>ObjectId</code>.</p>
      </div>
      <div className="model-legend">
        <span><i className="legend-dot green" /> Main records</span>
        <span><i className="legend-dot coral" /> Activity & community</span>
        <span><i className="legend-dot blue" /> <code>ObjectId</code> reference</span>
        <span className="legend-note">Photos and short histories are embedded. Growing lists live in their own collection.</span>
      </div>
      <div className="collection-grid">
        {collectionCards.map((collection) => (
          <article className={`collection-card ${collection.tone}`} key={collection.name}>
            <div className="collection-top">
              <span className="collection-icon">{collection.icon}</span>
              <span className="collection-db">MongoDB</span>
            </div>
            <h2>{collection.name}<span className="collection-count">Collection</span></h2>
            <p className="collection-description">{collection.description}</p>
            <div className="collection-fields">
              {collection.fields.map((field) => <span key={field}>{field}</span>)}
            </div>
            <div className="collection-refs">
              {collection.refs.map((ref) => <span key={ref}><ArrowUpRight size={11} /> {ref}</span>)}
            </div>
          </article>
        ))}
      </div>
      <div className="model-notes">
        <div className="model-note">
          <span className="note-number">01</span>
          <div><h3>One pet collection, two paths home.</h3><p><code>petListings.source</code> is either <code>shelter</code> or <code>user</code>. A shelter pet points to <code>shelterId</code>; a rehoming post points to <code>ownerUserId</code>.</p></div>
        </div>
        <div className="model-note">
          <span className="note-number">02</span>
          <div><h3>Embed what belongs together.</h3><p>Pet photos and a short application history are small and read with their parent, so they can be embedded. Comments and messages grow independently, so each gets its own collection.</p></div>
        </div>
        <div className="model-note">
          <span className="note-number">03</span>
          <div><h3>Analytics without slowing the app.</h3><p>A MongoDB outbox keeps track of events to send. A background worker forwards them to ClickHouse for views, favorites, and “waiting for their person” suggestions.</p></div>
        </div>
      </div>
      <div className="model-bottom-callout">
        <div><Database size={20} /><span><strong>MongoDB Compass</strong><small>Use the collections and sample documents here to inspect the live database once the API is connected.</small></span></div>
        <span className="model-callout-label">DOCUMENTS, NOT TABLES <ArrowUpRight size={14} /></span>
      </div>
    </section>
  );
}

type PetModalProps = {
  pet: Pet;
  isFavorite: boolean;
  onFavorite: () => void;
  onClose: () => void;
  onAsk: () => void;
};

function PetModal({ pet, isFavorite, onFavorite, onClose, onAsk }: PetModalProps) {
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="pet-modal" role="dialog" aria-modal="true" aria-labelledby="modal-pet-name">
        <button className="modal-close" onClick={onClose} aria-label="Close pet details"><X size={19} /></button>
        <div className="modal-photo"><img src={pet.image} alt={`${pet.name}, a ${pet.breed}`} /></div>
        <div className="modal-content">
          <div className="eyebrow"><span className="eyebrow-star">✳</span> {pet.source === "Shelter" ? "SHELTER PET" : "REHOMING WITH CARE"}</div>
          <h2 id="modal-pet-name">{pet.name}<span className="modal-species">{pet.species}</span></h2>
          <p className="modal-meta">{pet.breed} <span>·</span> {pet.ageLabel} <span>·</span> {pet.city}</p>
          <p className="modal-summary">{pet.summary}</p>
          <div className="modal-contact">
            <span className="contact-avatar">{pet.contactName.charAt(0)}</span>
            <span><small>A little hello to</small><strong>{pet.contactName}</strong><small>{pet.contactDetail}</small></span>
            {pet.source === "Shelter" && <BadgeCheck size={18} className="verified-mark" />}
          </div>
          <div className="modal-actions">
            <button className="dark-button" onClick={onAsk}>Ask about {pet.name} <ArrowRight size={16} /></button>
            <button className={`modal-save ${isFavorite ? "is-favorite" : ""}`} onClick={onFavorite} aria-label={isFavorite ? "Remove from saved" : "Save pet"}>
              <Heart size={18} fill={isFavorite ? "currentColor" : "none"} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export default App;
