# Vistula Task Manager Extended

An extended Task Manager web application built with HTML, CSS, JavaScript, GitHub Pages, and Supabase (PostgreSQL + PostgREST), supporting relational task categories, filtering, and live team-contributed task statistics.

## Student & Deployment Information

- **Student ID:** `74378`
- **GitHub Username:** `vistula-team-project-74378`
- **Repository:** https://github.com/vistula-team-project-74378/vistula-task-manager-extended
- **Deployed Application:** https://vistula-team-project-74378.github.io/vistula-task-manager-extended/
- **Application Metadata (`info.json`):** https://vistula-team-project-74378.github.io/vistula-task-manager-extended/info.json
- **Statistics Page (`statistics.html`):** https://vistula-team-project-74378.github.io/vistula-task-manager-extended/statistics.html

## Database Structure

The full SQL schema is located in `database.sql` and defines two tables:

### `categories`
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `BIGINT` | `PRIMARY KEY`, auto-generated identity |
| `name` | `TEXT` | `NOT NULL`, `UNIQUE` |

### `tasks`
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `BIGINT` | `PRIMARY KEY`, auto-generated identity |
| `title` | `TEXT` | `NOT NULL` |
| `description` | `TEXT` | Optional (`NULL`) |
| `completed` | `BOOLEAN` | `NOT NULL DEFAULT false` |
| `category_id` | `BIGINT` | `FOREIGN KEY` referencing `categories(id)` |

## Relationship Between `tasks` and `categories`

The database implements a **one-to-many (1:N)** relationship:
- One category in `categories` can be linked to many tasks in `tasks`.
- Each task in `tasks` stores a foreign key `category_id` pointing to `categories.id` (`ON DELETE SET NULL`).
- Through Supabase's PostgREST embedding (`select=*,categories(name)`), fetching tasks automatically joins and returns each task's category name.

## Example REST API Requests

Base URL: `https://<PROJECT_ID>.supabase.co/rest/v1` (with `apikey: <PUBLIC_PUBLISHABLE_KEY>` header):

- **Retrieve all categories:**
  `GET /categories?select=*`
- **Create a category:**
  `POST /categories` with JSON body `{"name": "University"}`
- **Retrieve tasks together with category names:**
  `GET /tasks?select=*,categories(name)`
- **Retrieve tasks from a selected category:**
  `GET /tasks?category_id=eq.1&select=*,categories(name)`
- **Retrieve incomplete tasks:**
  `GET /tasks?completed=eq.false&select=*,categories(name)`
- **Update a task, including its category:**
  `PATCH /tasks?id=eq.1` with JSON body `{"title": "Learn SQL", "category_id": 2, "completed": true}`

## Pull Requests (Team Collaboration)

- **Incoming Pull Request (merged into this repository):** https://github.com/vistula-team-project-74378/vistula-task-manager-extended/pull/1
- **Outgoing Pull Request (merged into partner's repository):** https://github.com/vistula-team-project-72564/vistula-task-manager-extended/pull/1
