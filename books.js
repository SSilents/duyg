import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  "https://ygorhjelejuagliaiaza.supabase.co",
  "sb_publishable_kcwuUmWcvxR0YNxpyse5XQ_w-FspC0F",
);
const BOOK_PAGE_URL = "https://ssilents.github.io/duyg/book-club/";
const form = document.querySelector("#book-form");
const booksList = document.querySelector("#books-list");
const booksStatus = document.querySelector("#books-status");
const formStatus = document.querySelector("#book-form-status");
const adminAuthButton = document.querySelector("#book-admin-auth");
const adminStatus = document.querySelector("#book-admin-status");
const search = document.querySelector("#book-search");
const escapeHtml = (value) => {
  const element = document.createElement("span");
  element.textContent = value ?? "";
  return element.innerHTML;
};
const formatDate = (date) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(new Date(date));
const setStatus = (element, message, isError = false) => {
  element.textContent = message;
  element.classList.toggle("error", isError);
};

let recommendations = [];
let voteCounts = {};
let userVotes = {};
let isAdmin = false;
let booksLoadVersion = 0;

async function ensureSession() {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (session) return session;
  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  return data.session;
}

function renderBooks() {
  const query = search.value.trim().toLocaleLowerCase();
  const visible = recommendations.filter((book) => [book.title, book.author, book.category, book.note, book.recommender].join(" ").toLocaleLowerCase().includes(query));
  if (!visible.length) {
    booksList.innerHTML = `<p class="empty-list">${query ? "No recommendations match that search." : "No recommendations yet. Add the first book to the shelf."}</p>`;
    return;
  }
  booksList.innerHTML = visible.map((book) => {
    const counts = voteCounts[book.id] ?? { up: 0, down: 0 };
    const userVote = userVotes[book.id];
    return `<article class="book-card">
    <p class="book-meta">${escapeHtml(book.category || "Other")} · ${formatDate(book.created_at)}</p>
    <h3>${escapeHtml(book.title)}</h3>
    <p class="book-meta">by ${escapeHtml(book.author)}</p>
    ${book.note ? `<p class="book-note">${escapeHtml(book.note)}</p>` : ""}
    <p class="book-byline">Recommended by ${escapeHtml(book.recommender || "Anonymous")}</p>
    <div class="book-votes" data-book-id="${book.id}">
      <button class="book-vote-button" type="button" data-book-vote="1" aria-label="Thumbs up for ${escapeHtml(book.title)}" aria-pressed="${userVote === 1}">👍 <span>${counts.up}</span></button>
      <button class="book-vote-button" type="button" data-book-vote="-1" aria-label="Thumbs down for ${escapeHtml(book.title)}" aria-pressed="${userVote === -1}">👎 <span>${counts.down}</span></button>
      ${isAdmin ? `<button class="book-delete-button" type="button" data-delete-book="${book.id}">Delete</button>` : ""}
    </div>
  </article>`;
  }).join("");
}

async function loadBooks() {
  const loadVersion = ++booksLoadVersion;
  setStatus(booksStatus, "Loading recommendations…");
  const { data, error } = await supabase.from("book_recommendations")
    .select("id, title, author, recommender, category, note, created_at")
    .order("created_at", { ascending: false });
  if (error) {
    if (loadVersion === booksLoadVersion) {
      setStatus(booksStatus, `Could not load recommendations: ${error.message}. Apply the database migration in supabase-duyg-migration.sql.`, true);
    }
    return;
  }
  let nextVoteCounts = {};
  let nextUserVotes = {};
  if (data.length) {
    const bookIds = data.map(({ id }) => id);
    const [{ data: reactions, error: reactionsError }, { data: { session }, error: sessionError }] = await Promise.all([
      supabase.from("book_reactions").select("book_id, user_id, vote").in("book_id", bookIds),
      supabase.auth.getSession(),
    ]);
    if (reactionsError) {
      if (loadVersion === booksLoadVersion) {
        setStatus(booksStatus, `Could not load votes: ${reactionsError.message}. Apply supabase-duyg-migration.sql.`, true);
      }
      return;
    }
    if (sessionError) {
      if (loadVersion === booksLoadVersion) {
        setStatus(booksStatus, `Could not load your session: ${sessionError.message}`, true);
      }
      return;
    }
    reactions.forEach((reaction) => {
      const counts = nextVoteCounts[reaction.book_id] ?? { up: 0, down: 0 };
      counts[reaction.vote === 1 ? "up" : "down"] += 1;
      nextVoteCounts[reaction.book_id] = counts;
      if (reaction.user_id === session?.user?.id) nextUserVotes[reaction.book_id] = reaction.vote;
    });
  }
  if (loadVersion !== booksLoadVersion) return;
  recommendations = data;
  voteCounts = nextVoteCounts;
  userVotes = nextUserVotes;
  renderBooks();
  setStatus(booksStatus, `${data.length} book${data.length === 1 ? "" : "s"} on the shelf`);
}

async function loadAdminAccess() {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) {
    setStatus(adminStatus, `Could not check admin access: ${sessionError.message}`, true);
    return;
  }
  isAdmin = false;
  if (session) {
    const { data: admin, error } = await supabase.from("admin_users")
      .select("user_id")
      .eq("user_id", session.user.id)
      .maybeSingle();
    if (error) {
      setStatus(adminStatus, `Could not check admin access: ${error.message}`, true);
      return;
    }
    isAdmin = Boolean(admin);
  }
  adminAuthButton.textContent = isAdmin ? "Sign out" : "Sign in with GitHub";
  setStatus(adminStatus, isAdmin
    ? "Administrator access enabled. You can remove recommendations."
    : "Administrators can sign in to remove recommendations.");
  renderBooks();
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  setStatus(formStatus, "Adding to the shelf…");
  try {
    const session = await ensureSession();
    const values = new FormData(form);
    const recommender = String(values.get("recommender") ?? "").trim();
    const { error } = await supabase.from("book_recommendations").insert({
      author_id: session.user.id,
      title: String(values.get("title") ?? "").trim(),
      author: String(values.get("author") ?? "").trim(),
      recommender: recommender || "Anonymous",
      category: String(values.get("category") ?? "Other"),
      note: String(values.get("note") ?? "").trim(),
    });
    if (error) throw error;
    form.reset();
    setStatus(formStatus, "Recommendation added. The shelf is better for it.");
    await loadBooks();
  } catch (error) {
    setStatus(formStatus, `Could not add recommendation: ${error.message}`, true);
  } finally {
    button.disabled = false;
  }
});

booksList.addEventListener("click", async (event) => {
  const voteButton = event.target.closest("[data-book-vote]");
  const deleteButton = event.target.closest("[data-delete-book]");
  if (!voteButton && !deleteButton) return;

  if (voteButton) {
    voteButton.disabled = true;
    try {
      const session = await ensureSession();
      const { error } = await supabase.from("book_reactions").upsert({
        book_id: voteButton.closest("[data-book-id]").dataset.bookId,
        user_id: session.user.id,
        vote: Number(voteButton.dataset.bookVote),
      }, { onConflict: "book_id,user_id" });
      if (error) throw error;
      await loadBooks();
    } catch (error) {
      setStatus(booksStatus, `Could not save vote: ${error.message}`, true);
      voteButton.disabled = false;
    }
    return;
  }

  if (!isAdmin || !window.confirm("Delete this book recommendation? This cannot be undone.")) return;
  deleteButton.disabled = true;
  try {
    const { error } = await supabase.from("book_recommendations")
      .delete()
      .eq("id", deleteButton.dataset.deleteBook);
    if (error) throw error;
    await loadBooks();
  } catch (error) {
    setStatus(booksStatus, `Could not delete recommendation: ${error.message}`, true);
    deleteButton.disabled = false;
  }
});

adminAuthButton.addEventListener("click", async () => {
  if (isAdmin) {
    const { error } = await supabase.auth.signOut();
    if (error) {
      setStatus(adminStatus, `Could not sign out: ${error.message}`, true);
      return;
    }
    isAdmin = false;
    adminAuthButton.textContent = "Sign in with GitHub";
    setStatus(adminStatus, "Signed out.");
    renderBooks();
    return;
  }

  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) {
    setStatus(adminStatus, `Could not check sign-in status: ${sessionError.message}`, true);
    return;
  }
  if (session) await supabase.auth.signOut();

  const { error } = await supabase.auth.signInWithOAuth({
    provider: "github",
    options: { redirectTo: BOOK_PAGE_URL },
  });
  if (error) setStatus(adminStatus, `Could not start GitHub sign-in: ${error.message}`, true);
});

search.addEventListener("input", renderBooks);
document.querySelector("#refresh-books").addEventListener("click", loadBooks);
supabase.auth.onAuthStateChange(() => {
  Promise.resolve().then(() => Promise.all([loadAdminAccess(), loadBooks()]));
});
await loadAdminAccess();
loadBooks();