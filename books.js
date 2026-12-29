import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(
  "https://ygorhjelejuagliaiaza.supabase.co",
  "sb_publishable_kcwuUmWcvxR0YNxpyse5XQ_w-FspC0F",
);
const form = document.querySelector("#book-form");
const booksList = document.querySelector("#books-list");
const booksStatus = document.querySelector("#books-status");
const formStatus = document.querySelector("#book-form-status");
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

async function ensureSession() {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (session) return session;
  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  return data.session;
}

let recommendations = [];
function renderBooks() {
  const query = search.value.trim().toLocaleLowerCase();
  const visible = recommendations.filter((book) => [book.title, book.author, book.category, book.note, book.recommender].join(" ").toLocaleLowerCase().includes(query));
  if (!visible.length) {
    booksList.innerHTML = `<p class="empty-list">${query ? "No recommendations match that search." : "No recommendations yet. Add the first book to the shelf."}</p>`;
    return;
  }
  booksList.innerHTML = visible.map((book) => `<article class="book-card">
    <p class="book-meta">${escapeHtml(book.category || "Other")} · ${formatDate(book.created_at)}</p>
    <h3>${escapeHtml(book.title)}</h3>
    <p class="book-meta">by ${escapeHtml(book.author)}</p>
    ${book.note ? `<p class="book-note">${escapeHtml(book.note)}</p>` : ""}
    <p class="book-byline">Recommended by ${escapeHtml(book.recommender || "Anonymous")}</p>
  </article>`).join("");
}

async function loadBooks() {
  setStatus(booksStatus, "Loading recommendations…");
  const { data, error } = await supabase.from("book_recommendations")
    .select("id, title, author, recommender, category, note, created_at")
    .order("created_at", { ascending: false });
  if (error) {
    setStatus(booksStatus, `Could not load recommendations: ${error.message}. Apply the database migration in supabase-duyg-migration.sql.`, true);
    return;
  }
  recommendations = data;
  renderBooks();
  setStatus(booksStatus, `${data.length} book${data.length === 1 ? "" : "s"} on the shelf`);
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

search.addEventListener("input", renderBooks);
document.querySelector("#refresh-books").addEventListener("click", loadBooks);
loadBooks();