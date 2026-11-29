
const API = "/api";

// Get saved authentication token
function getToken() {
    return localStorage.getItem("blogToken");
}

// API request helper
async function apiRequest(url, options = {}) {
    const token = getToken();

    const headers = {
        "Content-Type": "application/json",
        ...(options.headers || {})
    };

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(url, {
        ...options,
        headers
    });

    const data = await response.json().catch(() => ({}));

    if (response.status === 401 || response.status === 403) {
        localStorage.removeItem("blogToken");
        localStorage.removeItem("blogUser");

        if (!location.pathname.endsWith("/login.html")) {
            location.href = "/login.html";
        }

        throw new Error(data.message || "Please login again");
    }

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong");
    }

    return data;
}

// Display messages
function showMessage(elementId, message, success = false) {
    const element = document.getElementById(elementId);

    if (!element) return;

    element.textContent = message;
    element.className = success ? "success" : "error";
}

// Escape blog text before displaying it
function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

// ------------------------------
// REGISTRATION
// ------------------------------

const registerForm = document.getElementById("registerForm");

if (registerForm) {
    registerForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const name = document.getElementById("name").value;
        const email = document.getElementById("email").value;
        const password = document.getElementById("password").value;

        try {
            const data = await apiRequest(`${API}/register`, {
                method: "POST",
                body: JSON.stringify({ name, email, password })
            });

            showMessage("message", data.message, true);

            registerForm.reset();

            setTimeout(() => {
                location.href = "/login.html";
            }, 1000);

        } catch (error) {
            showMessage("message", error.message);
        }
    });
}

// ------------------------------
// LOGIN
// ------------------------------

const loginForm = document.getElementById("loginForm");

if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const email = document.getElementById("email").value;
        const password = document.getElementById("password").value;

        try {
            const data = await apiRequest(`${API}/login`, {
                method: "POST",
                body: JSON.stringify({ email, password })
            });

            localStorage.setItem("blogToken", data.token);
            localStorage.setItem("blogUser", JSON.stringify(data.user));

            location.href = "/dashboard.html";

        } catch (error) {
            showMessage("message", error.message);
        }
    });
}

// ------------------------------
// DASHBOARD
// ------------------------------

const blogForm = document.getElementById("blogForm");

if (blogForm) {
    if (!getToken()) {
        location.href = "/login.html";
    } else {
        loadDashboard();
    }

    async function loadDashboard() {
        try {
            const user = await apiRequest(`${API}/profile`);

            document.getElementById("userName").textContent = user.name;

            await loadBlogs();

        } catch (error) {
            showMessage("blogMessage", error.message);
        }
    }

    // Load only the logged-in user's blogs
    async function loadBlogs() {
        try {
            const blogs = await apiRequest(`${API}/blogs`);
            const blogList = document.getElementById("blogList");

            blogList.innerHTML = "";

            if (blogs.length === 0) {
                blogList.textContent = "You have not published any blogs yet.";
                return;
            }

            blogs.forEach(blog => {
                const card = document.createElement("div");
                card.className = "blog-card";

                card.innerHTML = `
                    <h3>${escapeHTML(blog.title)}</h3>
                    <p>${escapeHTML(blog.content)}</p>
                    <small>${escapeHTML(blog.created_at)}</small>
                    <div class="blog-actions">
                        <button class="edit-btn" data-id="${blog.id}">Edit</button>
                        <button class="delete-btn" data-id="${blog.id}">Delete</button>
                    </div>
                `;

                blogList.appendChild(card);
            });

        } catch (error) {
            showMessage("blogMessage", error.message);
        }
    }

    // Create a new blog
    blogForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const title = document.getElementById("title").value;
        const content = document.getElementById("content").value;

        try {
            const data = await apiRequest(`${API}/blogs`, {
                method: "POST",
                body: JSON.stringify({ title, content })
            });

            showMessage("blogMessage", data.message, true);

            blogForm.reset();
            await loadBlogs();

        } catch (error) {
            showMessage("blogMessage", error.message);
        }
    });

    // Edit or delete a blog
    document.getElementById("blogList").addEventListener("click", async (event) => {
        const id = event.target.dataset.id;

        if (!id) return;

        // Edit blog
        if (event.target.classList.contains("edit-btn")) {
            const blogs = await apiRequest(`${API}/blogs`);
            const blog = blogs.find(item => String(item.id) === id);

            if (!blog) return;

            const newTitle = prompt("Enter new blog title:", blog.title);

            if (newTitle === null || !newTitle.trim()) return;

            const newContent = prompt("Enter new blog content:", blog.content);

            if (newContent === null || !newContent.trim()) return;

            try {
                const data = await apiRequest(`${API}/blogs/${id}`, {
                    method: "PUT",
                    body: JSON.stringify({
                        title: newTitle.trim(),
                        content: newContent.trim()
                    })
                });

                showMessage("blogMessage", data.message, true);
                await loadBlogs();

            } catch (error) {
                showMessage("blogMessage", error.message);
            }
        }

        // Delete blog
        if (event.target.classList.contains("delete-btn")) {
            if (!confirm("Are you sure you want to delete this blog?")) {
                return;
            }

            try {
                const data = await apiRequest(`${API}/blogs/${id}`, {
                    method: "DELETE"
                });

                showMessage("blogMessage", data.message, true);
                await loadBlogs();

            } catch (error) {
                showMessage("blogMessage", error.message);
            }
        }
    });
}

// ------------------------------
// PROFILE
// ------------------------------

const profileForm = document.getElementById("profileForm");

if (profileForm) {
    if (!getToken()) {
        location.href = "/login.html";
    } else {
        loadProfile();
    }

    async function loadProfile() {
        try {
            const user = await apiRequest(`${API}/profile`);

            document.getElementById("profileName").value = user.name;
            document.getElementById("profileEmail").value = user.email;

            document.getElementById("profileDate").value =
                user.created_at || "";

        } catch (error) {
            showMessage("profileMessage", error.message);
        }
    }

    profileForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const name = document.getElementById("profileName").value;

        try {
            const data = await apiRequest(`${API}/profile`, {
                method: "PUT",
                body: JSON.stringify({ name })
            });

            showMessage("profileMessage", data.message, true);

            const savedUser = JSON.parse(
                localStorage.getItem("blogUser") || "{}"
            );

            savedUser.name = name;
            localStorage.setItem("blogUser", JSON.stringify(savedUser));

        } catch (error) {
            showMessage("profileMessage", error.message);
        }
    });
}

// ------------------------------
// LOGOUT
// ------------------------------

const logoutBtn = document.getElementById("logoutBtn");

if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
        localStorage.removeItem("blogToken");
        localStorage.removeItem("blogUser");

        location.href = "/login.html";
    });
}
