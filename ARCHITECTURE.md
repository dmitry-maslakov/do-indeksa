# Architecture

Do indeksa is one Next.js app. Pages render on the server and call feature code directly, writes go through server actions, and reads that the browser starts go through GET route handlers. The browser posts to three handlers: `/api/auth` is better-auth, `/api/monitoring` passes error reports to Sentry, and `/api/events` takes analytics batches, which are also sent when a page closes, and a server action cannot do that.

Postgres holds accounts, what students do and the composed sets of tasks. Faculties, exams, tests, study programmes, admission numbers, topics, tasks, variants and theory are Markdown and YAML files in `content/`.

## Code map

`src/app` holds routes. A `page.tsx` sets metadata, layout and Suspense boundaries; what loads or renders data for one route is in the `_components` next to it. The app shell, with navigation and footer, is in `(app)/_components/shell`. The layouts of the route groups `(site)`, `(read)`, `(task)`, `(test)`, `(faculty)` and `(landing)` render the shell with the parts they show, so the server sends the final navigation.

`src/features` holds the product code. A folder owns its server functions, components and hooks, its `actions.ts` when it writes, and its analytics events in `*-events.ts`:

- `catalog` reads content: faculties, exams, topics, tasks. It has the answer checker and the shared part of the content build.
- `progress` turns attempts into task status, topic status, statistics and a plan of what to solve next.
- `practice` is work on one task: the answer field, hints and solutions, task sessions, reports.
- `bank` is the task list with filters and search, and the queue of tasks beside an open task.
- `variants` lists exam variants, picks the weekly one and composes tests from chosen topics.
- `tests` runs a variant as a test, grades it and builds the review.
- `theory` renders theory pages.
- `admission` reads study programmes and admission years.
- `account` is Google sign-in, the prompts to save progress and the merge of a guest into an account.

The order of modules: `catalog` imports no other feature. `progress`, `variants`, `theory` and `admission` import `catalog`. `practice` imports `catalog` and `progress`; `bank` imports these two and `practice`; `tests` imports `catalog`, `progress`, `practice` and `variants`; `account` imports `tests`. No feature imports a route.

`src/components` is UI shared by several features, with shadcn in `components/ui`. `src/lib` has helpers; the only thing it knows about exams is their addresses and the exam cookie. `src/i18n` has the locales and navigation, `src/db` the Drizzle schema and the migrate and cleanup scripts, `src/server` the infrastructure: database client, env, auth, current profile, action clients, analytics sinks. None of these import features or routes. `src/proxy.ts` runs before every page.

Biome plugins enforce the structure: `layers.grit` the order of modules, `database.grit` that routes and actions reach the database only through feature functions, `navigation.grit` that links and redirects come from `@/i18n/navigation`, `refresh.grit` that actions refresh a page with `refreshPage`.

`messages/` has the UI strings for `sr-Latn`, `ru` and `en`. `[locale]/layout.tsx` sends them to the browser without the namespaces in `serverNamespaces`, which only server components may read. `global-error.tsx` renders outside that layout, so `next.config.ts` puts its strings into the build.

## Exams and addresses

Every page of an exam lives under the exam's address, `/<faculty>/<exam>/…` (`/ftn/p1/bank`). The code takes faculties, exams, tests and programmes only from content records, and a unit test fails when one of their ids appears in `src/`. A function that depends on the exam takes its id as an argument. Pages and route handlers under the address of an exam read it from `params` with `examAt`. Actions and the handlers in `src/app/api` get the address from the client and parse it with `examPathSchema`. Both accept open exams only.

Code inside an exam writes exam-relative hrefs (`/bank`). `ExamBase` passes the exam's address to the client, and `Link`, `useRouter` and `usePathname` from `@/i18n/navigation` add and strip it, as next-intl does with the locale. `exam={null}` marks a link that leaves the exam, `serbian` a link to a page that exists in Serbian only. Server redirects are prefixed with `inExam`.

Faculty pages (`/<faculty>`) and programme pages (`/<faculty>/programs/<slug>`) exist in Serbian only: the proxy redirects their `/ru` and `/en` addresses with a 308. The prose of tasks, theory, solutions and exam descriptions is Serbian under a translated interface, so their other locales are `noindex`.

The last exam a student opened is in the `__Host-exam` cookie, and `/` redirects to it. The browser writes the cookie, not the proxy: Next strips the headers that tell a prefetch from a visit before the proxy runs, and a visible link must not change the exam. `/?pick=1` shows the landing to a student who has the cookie.

Tasks and theory are the same under every exam that has them. Their canonical address is under the first open exam by `order` (`canonicalHref`), and only that copy is in the sitemap. Lists, solutions of variants and the exam home are canonical at their own address. A shared test at `/v/<code>` is `noindex` but not disallowed in `robots.ts`, so that messengers can show its preview.

`src/lib/legacy-addresses.ts` maps the addresses of the previous site and those without an exam to the current ones in one 301. They belong to the first exam, so the table names it.

## Rendering

A page renders what is the same for everyone from its params alone, and Next keeps that shell in its memory cache. The student's data streams in through Suspense. The shared layouts read no cookie or header, because one such read makes every page below them render on each request.

Tasks, theory, tests, solutions, faculties, programmes and further pages of a bank list are prerendered in Serbian only. Next rejects a dynamic route without a page, so `prerendered` keeps one Russian and one English page of each such route, in every exam that the route is inside. Any other address renders on its first visit to each server. Of the tasks, the build prerenders those of the exam's past papers and the first picks of the planner in each topic for a student without history. Each page adds to the image, so the number of picks is fixed per topic and does not grow with the bank.

Bank cards and task pages get their formulas as HTML from `catalog/tasks.ts`, which keeps rendered Markdown in a cache bounded by bytes, so the browser has no Markdown code there. Theory and solutions pages send formulas as TeX, and `components/formula.tsx` draws them on the server and again during hydration. Ready HTML would be in the page twice, in the markup and in the React payload, and Googlebot reads only the first 2 MB of a page.

Filters and search live in the URL through nuqs; the topic of the bank is a path segment, so each topic has a prerendered shell. Lists that grow in the browser, the bank and the test history, fetch further pages with `useFeed` from a route handler that parses its input like the page. The server renders the first page.

The queue beside a task lives in the bank layout, above the task page, so it stays mounted from task to task. Each task page hands it the promise of a new queue, and it marks the open task from the address at once. A queue carries the time it was planned: an older one never replaces a newer one. A task opened in the visit stays in the list when the new queue was planned before its opening was saved.

### Errors

A page cannot change its status once its shell has streamed. It therefore looks up its record from the params and calls `notFound()` before anything streams. The proxy answers 404 only for an exam that is not open and for a path that cannot be decoded or contains `[`, `]` or an encoded `%`: Next answers such a path with an empty page or a 500.

A block with the student's data sits in a `PersonalBoundary` around its Suspense, so a failed read replaces only that block: with a version without the data where there is one, or with `LoadFailed`. New data from the server resets the boundary. Where a wrong fallback would lose work, the failure is shown instead: a test whose draft cannot be read opens only from a copy in the browser that the student has changed, because a new test would hide a draft from another device.

When a script of a page fails to load, React does not hydrate the shell and no error screen appears. `LoadNotice` covers this case: it is in the server HTML, hidden, and leaves the DOM when the shell hydrates. An inline script shows it some seconds after the `load` event, which waits for every script of the page, and CSS shows it when JavaScript is off. After a navigation, Next requests the data of the page again when the connection returns, but not its scripts; `error.tsx` then loads the page once more.

## Content format

`content/` is a small public sample with invented facts. Production builds read a private task bank in the same format from the folder in `CONTENT_DIR`. `content-collections.ts` lists the collections, which are in the `*-collections.ts` files of the features. Rules that compare records are in `catalog/content-rules.ts`, `admission/program-rules.ts` and `admission/admission-rules.ts`.

Records refer to each other by id, which is the file name. The build fails with the file and the reason on an unknown key or id, on points or minutes that do not add up, and on Markdown or TeX that does not render.

- `faculties/<faculty>.yaml`: names with their Serbian cases, city, site, and official pages under `links`, which other records name by key. `checked` is the date up to which the next call for applications (konkurs) was not published. A faculty that does not publish its lowest scores says in `cutoffs` how they were calculated. A faculty with an open exam needs at least one programme; one without has no page.
- `exams/<faculty>-<exam>.yaml`: `open: true` is the only switch that opens an exam; a closed one is validated in the same way, and `planned: true` lists it as coming soon in the exam switcher and on the landing. An exam without a `test` stays closed and has a `summary`. `topics`, in order, are what the topic map, the bank, the theory list, suggestions and composed tests show. When `title` equals `name`, the exam has no code like P1, and texts call it by its subject. `about` gives an open exam an about page.
- `tests/<test>.yaml`: faculty, subject, minutes, positions with points and minutes, and the form of answer, `written` or `choice`. Either every position has a `topic`, or each lists the difficulties it takes, from easy to hard. A choice test may fix the number of `options` and have a `penalty`: `wrong` as a `share` of the points or as fixed `points`, and `blank` in points.
- `topics/<topic>.yaml`: names, icon, task `types`, and `keys`, the symbol keys of the answer field. The keys are the same for all tasks of a topic, so they say nothing about the answer to one task.
- `tasks/<task>.md`: the statement as the body, with `topic`, `type`, `difficulty`, up to three `hints`, a `solution` and the answer described below. `<task>.svg` beside it is its figure. `source` is `Do indeksa` or a past paper, `FTN P3 prijemni 2025, zadatak 3`; without an exam title it means the first exam of the faculty by `order`. A paper of a later sitting or a mock exam held by the faculty says so after the year: `FON prijemni 2025, 2. rok, zadatak 3`, `FON prijemni 2025, 1. probni, zadatak 3`. `origin` is a note that the build leaves out.
- `variants/<variant>.yaml`: one task per position of its `test`. `kind` is `official`, `curated` or `weekly`. An official one of a later sitting has `sitting`, a mock exam held by the faculty has `mock`, both numbered within the `year`.
- `theory/<topic>/index.md` with `##` sections, and `theory/<topic>/methods/<slug>.md`. The blocks are `:::remember`, `:::example`, `:::mistake` and `:::formulas`. `sections` limits a section to some exams. Images are svg files beside `index.md`.
- `programs/<faculty>/<slug>.md`: the exam of the programme and, in `otherExams`, those accepted instead. A programme has a page only with `checked`, the date of the comparison with the official sources, and the build then requires every field the page needs. While its exam is closed the build drops `checked`, so a faculty can be prepared before it opens.
- `admissions/<faculty>/<year>.yaml`: link to the konkurs, scoring, thresholds and a row of places, tuition and cutoffs per programme. The newest year also needs `wishes`, `schedule` and `fees`. Cutoffs come together with a link to the `statistics`, and `null` is a number the source does not publish. `scoring.exam.factor` turns the points of the exam into points for admission; with it Serbian texts call the first `poeni` and the second `bodovi`.

A task, a theory topic or a method that names exams in `exams` belongs to these only, and its page in any other exam is a 404. A method without `exams` takes those of its theory. A task or a theory topic without `exams` belongs to every exam that has its topic; in the others it opens by its link but is not offered. `bankOf` is the only source of an exam's tasks for lists, queues and composed tests.

A weekly variant is named `nedelja-<Monday>` or `nedelja-<Monday>-<test>`, and its tasks after it, with `-01`, `-02` and so on. Where positions have topics, each task has difficulty 3 or more. Until it is marked `released: true`, its tasks stay out of the bank, search, practice and the sitemap, but open by their links. After that it is listed with the curated tests. A week without its own variant takes a curated test in turn. The home page caches the weekly card for up to an hour, so a new week can start with the old card.

The title and description of a task page take their text from the statement, with formulas written as text during the build. A statement therefore cannot open with a formula that `lib/formula-text.ts` cannot write.

The build writes the tasks to `.content-collections/tasks.json` and the other records into the server code. `catalog/task-store.ts` reads the file once per process and keeps it on `globalThis`, because pages, route handlers and the instrumentation hook each load their own copy of a module. The hook loads the store, so a server without tasks exits at the start. Code takes tasks from the store, never from `content-collections`.

### Written answers

`check` lists the parts of the answer. Each part has `expected` in LaTeX and may add:

- `part`: the letter of the part in the statement, where it is written as `**a)**`. Several checked parts can share a letter.
- `var`: the unknown the part asks for, as TeX without dollar signs: `x`, `(x, y)`, `|z|`.
- `unit`: TeX shown after the field. The student does not type it.
- `label`: a caption over the field, Serbian text with TeX only inside `$…$`. Without `var` a short label is read as the unknown, so a short caption needs `var`.
- `kind`: how the answer is typed and compared. Without it the kind follows from `expected`; a bare pair `(a, b)` and `\emptyset` are ambiguous and need it.

The kinds:

- `value`: one number or expression.
- `values`: values in no order, such as roots.
- `sequence`: a list whose order matters.
- `point`, `points`: one tuple, or tuples in no order.
- `interval`: an interval, a union or isolated points.
- `yesno`: a question answered with `yes` or `no`. It is easy to guess, so the build rejects a task that has only such parts.

`answer` is an optional text of the result; without it the result is built from `check`. The build sends every `expected` through the boxes of the answer field and fails when the part is not graded right.

### Answers by option

`choice` has two to six `options`, shown as A, B and so on, and the `correct` letters. `many: true` lets several be right and tells the student so, even when only one is. In a single choice the letter is one part; with `many` each option is a part, right when it is marked exactly when it is correct.

A task has `check`, `choice` or both. With both it is written in practice and in a written test, and shown with its options in a choice test. `getTask` in `catalog/tasks.ts` makes that decision from the form of the test and returns the task with only the part that counts, so the field, the grading and analytics never choose. The review shows an answer in the form it was given in.

`scoring` decides the points of a task in a test: `proportional`, the default, gives the share of right parts, and `whole` gives the points only when every part is right.

## Checking answers

Answers are checked on the server with Compute Engine, in practice by `checkAnswer` and in a test when it is finished. Hints, results and solutions are public content: a task page holds them, hidden until the student opens one. An opening is saved as a reveal, because it changes what the next answer says about the student.

A part is sent as one string whatever its field looks like, with its boxes joined by `;`: `1;4`, `(3;2);(1;1)`, `(-\infty;-1)\cup(0;1]`, `\emptyset`. `catalog/answer/boxes.ts` translates between boxes and strings, so the database, the test runner and the review do not depend on the field. In this string and in `expected` a decimal comma is written `{,}`, and a plain comma separates values. Only in a box of the field does a typed comma between digits make a decimal comma: there `1,4` is one number and `1, 4` two.

`catalog/answer/notation.ts` brings the usual Serbian spellings to one form before parsing: `tg`, a colon as division, thousands separated by a point, a name before `=`, a typed unit. Values and points are compared as sets, intervals after joining the pieces that touch, and formulas with unknowns at fixed points. A part that cannot be read is `unreadable` and comes back with the box and the reason; it is not wrong.

Each attempt stores the difficulty of the task, the version of the checker and `keyRev`, the hash of the expected answers, so results can be recomputed when content or grading changes. An answer by option is stored under the hash of the options and the correct letters, which tells the two forms of one task apart. Adding options to a written task keeps its history.

## Practice

### Sessions, sittings and visits

A task session is the time a task page is open. While the page is visible it pings, and a ping, answer, reveal or skip soon after the previous signal extends the session; a later one opens a new session. The time on a task is `last_seen_at - started_at` on the database clock.

A session is `first` until the task has been worked on, meaning an answer with a part right or wrong or an opened result or solution, and an hour has passed since the last answer, reveal or skip on it. After that it is `retry`. A hint, an unreadable answer or a skip alone keeps the next session `first`. In a test and its review the session is `mock`, and work on the task there makes the next bank session `retry` at once.

A sitting is a run of events on one task without an hour of silence (`progress/learning/sittings.ts`). A right answer or an opened result or solution closes the sitting for answers: the page restores that state after a reload, and `checkAnswer` records no more answers in it. Only bank sessions count here, so a test or its review does not lock a task in the bank. Old answers given after an opened solution carry `after_shown` and count for no status or statistic.

A visit is a run of work without a break of four hours. The queue counts it per topic from task sessions; the learning model counts it across topics from first answers and opened results or solutions. An answer in a test ends the visit of the learning model.

### Learning model

An answer with an empty or unreadable part and no wrong part is unfinished: it counts for no status or topic progress.

`progress/learning/knowledge` estimates the chance to solve a task. It folds the log of the student's events into a logistic model with a level, deviations per topic and task type, a guess floor for choice tasks and a calibration per difficulty. It reads the tasks of all exams in the exam's topics, while the weights of topics come from the exam's past papers. The chance of an exam task of a topic fills the topic's bar, and the topic's status is derived from it and from the answers. `reference-values.test.ts` holds the engine to values recorded from the reference model.

The exam date comes from the `schedule` of the admission years. After the last known date the next one is estimated a year later.

`pickTask` in `progress/learning/pick-task.ts` picks the task with the highest sum of its value, the expected gain of exam points per minute around a target chance, and its repeat score. `repeats/repeat-rules.ts` limits the share and the level of repeats. The intervals and priorities of repeats were chosen by hand and are not fitted to data.

`progress/suggestion.ts` picks the topic for today. A new student gets the first topic. During a visit the topic stays while its best task is worth a set share of the best one in any topic, and a run of misses in the topic ends it. A miss is a first answer at most half right, a first answer after a hint that is not fully right, or a result or solution opened before the first answer.

`/bank/start/<topic>` and `/bank/similar/<id>` are GET route handlers that redirect. The first opens the planned task of a topic. The second opens a task similar to the given one and, when there is none, the start of the topic for today or the bank. When the student's data cannot be read, the first opens the first task in the list of the topic, and the second chooses as for a student without history.

`learningAsOf` folds the log into the student's state as of any moment, and `getLearning` is the read for the present. `bank/queue` uses this to replay a visit instead of storing it: it plans the rows as of the start of the visit, and every touch since then removes its task and adds a row at the bottom. Rows already shown therefore keep their place until the student takes them.

## Tests

### Composed tests

Composing a test and swapping a task are actions that save the set of tasks and redirect to its code at `/v/<code>`. Next does not report the redirect of an action as a router transition, so the caller reports the navigation to analytics. A set that was never saved has the address `/variants/set-…`, which redirects to the code once there is one.

A composed test follows the positions of the exam. A task comes from the topic of its position or, where positions have difficulties, from the topic used least so far. With chosen topics the tasks come from these only.

### Drafts

A running test lives in the browser (zustand with localStorage) and is saved as a draft in its `test_sessions` row, so it survives a reload and a change of device. The draft is never graded and is in no history or statistic. Answers and visits are placed by task id, so a release that changes the order of a variant moves no answer to another task.

Each write raises the `revision` of the draft. A save or a submit carries the revision it is based on, and the server refuses an older one and returns the stored draft. The browser then takes the stored answers, keeps its own unsaved ones and sends the result.

A test is left when nothing has happened in it for more than a day. Its clock runs through shorter breaks, as on the real exam, and leaves out longer ones. A left test without answers starts fresh; one with answers asks whether to continue or to start over.

A test belongs to the exam it was started in, `exam_id`, whatever address a later request comes from. The same set opened under two exams is two drafts. The history, the statistics and `/review` of an exam list its own tests; a link to a review opens under any exam.

### Finishing

Finishing is one transaction: each visit to a task becomes a `mock` task session, the answers are graded into attempts, the draft is cleared and `finished_at` is set. `rules` keeps the points, minutes and penalty of the test and whether it was the weekly one, so a later change of the exam does not change the result. A row without `rules` takes the current ones.

The client picks the test id, so a second submit of the same answers opens the same review. A finished test never changes: a save or submit under its id with a new answer is refused, and the client sends it again as a new test. The same happens when the id belongs to another profile, for example after the session expired.

The score is the points of each task by its `scoring`. With a penalty only a fully right answer gives points, a wrong one and a blank take off their costs, and the total may be negative. Only such a test offers "Ne znam", which costs nothing. It counts as a blank in task status, mistakes and repeats, and as a failed answer with a lower weight in the learning model. The score is practice feedback and says nothing about how a faculty would grade the same work.

## Profiles

A profile is the student, and the better-auth user is only how they sign in. Sessions, attempts, reveals, skips and reports point at `profiles.id`. Feature functions take the profile id as an argument and scope every query to it. The id comes from `src/server/profile.ts`, from the session or the cookie, never from request input.

A guest gets a profile on the first action, keyed by a random token in the httpOnly `__Host-profile` cookie; the database has its hash. That cookie never opens a profile that has a user. An account without a guest gets its profile at sign-in. Rendering a page never creates a profile, and the action client refuses crawlers, so they never get one.

When someone signs in with a guest cookie, the account takes over the guest profile. If the account already has a profile, the sessions and reports of the guest move into it, the guest's id is added to `guest_ids` and the guest profile is deleted. Session foreign keys cascade on update, so attempts, reveals and skips follow. Sign-in sets a readable cookie, and while it is set each full page load runs the merge, and so does every action that uses a profile. If the merge fails, the action still saves and the cookie stays for the next try.

A scheduled job, `src/db/cleanup.mts`, deletes idle guest profiles, those with a history much later than empty ones, and expired sign-in sessions. Deleting an account puts its profile id and the ids of its merged guests in `analytics_erasures`, and the same job then deletes the analytics of these profiles and of the browsers they were used in.

### Actions on a bad connection

Next runs the actions of a tab one at a time, so the browser aborts an action whose answer has not started in time (`lib/request-limit.ts`), and the next one runs. An action that fails on the network waits in Next (`experimental.useOffline`) and is sent again when the connection returns. In both cases the server may have finished the first request. The browser therefore picks the id of each answer, reveal, skip and report, and the server stores an id once. A reveal whose save failed is sent again before the next answer, so a hint is stored before the answer it helped.

An action sent after the student opened another page is posted to that page, and Next may forward it to a route that has the action. Next drops the cookies of a forwarded response, so a forwarded action creates no guest profile and fails instead.

React does not hydrate streamed content while the router waits for an action. The browser writes the current address to the history right after it sends the merge of a guest, and that frees the router.

## Analytics

Adapters call `track()` from `src/server/analytics.ts` after the transaction commits, never during render. Events go to ClickHouse and OpenPanel after the response is sent, so a failed sink never fails a request. Browser events go through the queue in `lib/analytics-browser.ts`. Both kinds are validated with the same `defineEvent` schemas, and an unknown or invalid browser event is dropped. Nothing is recorded for a visitor who opted out or sends Global Privacy Control.

## Releases

### Open tabs

A tab opened before a release runs the old client code against the new server. Next sends the page of the new release to the old code when an action refreshes the page or changes a cookie, so an action called from such a tab does neither. It does not renew the session cookie, it merges a guest but leaves the cookies to the next page load, and it is refused when it would create a guest profile or change the analytics choice. `src/server/release.ts` makes the comparison. A redirect is safe, because the browser then loads the new page in full.

The server can refuse such an action, not know it or not accept its input. The page then asks the student to reload, but only where the student waits for the result: an answer check, a report, a composed or swapped test, a submitted test, the analytics switch. Saves in the background, such as a draft, a session or a reveal, show no message. The answers survive: those of a test are in the browser, and a typed answer in practice is kept in `sessionStorage` until then.

### Static files

Cloudflare serves `/_next/static` in production from an R2 bucket, not from the pods. CI uploads the static files of every build of `main` before its image is tagged, and the bucket keeps them all. Two builds run side by side during a rollout, so a page always finds the scripts of the build that rendered it, and so does an old tab. A pull request preview serves its own files.

### Connections

The image keeps idle connections open for 100 seconds (`KEEP_ALIVE_TIMEOUT` in the `Dockerfile`). The proxy in front keeps them for 90 seconds, so it never sends a request into a connection that the server is closing.

### Migrations

The migrations of a release run before its pods start, so the pods of the previous release use the new schema until the rollout ends. Their queries name the columns of their own `schema.ts`, also the ones no code reads. A column or a table is therefore removed in two releases:

1. The first takes it out of the code and `schema.ts` and commits the generated migration without the `DROP`. For a required column without a default the migration contains `DROP NOT NULL` instead.
2. The second drops it in a migration created with `pnpm db:generate --custom`.

A new column has a default or is nullable; `SET NOT NULL` comes in a later release. CI checks the migrations with squawk (`.squawk.toml`). When no running release depends on the changed thing any more, a line `-- squawk-ignore <rule>` above the statement allows it; the rule name is in the message of the failed check.

### Content

Task ids never change, because attempts refer to them. CI fails a pull request that renames or deletes a file under `content/tasks`.

Pull requests build and test with the public `content/`, and the preview image holds only that. Pull requests from this repository also run the browser tests on the private bank, on its branch with the same name if there is one. Builds of `main`, including the hourly one, contain the bank. Actions logs are public, so a failure on the bank is reported without its message: the build lists file names, a test its title and line. A local run with `CONTENT_DIR=bank` shows the message.

The bank is validated against the app's `main`. A change to the content format therefore lands in the app first, together with `content/`, and then in the bank. Until the bank catches up, builds of `main` fail and production keeps the previous image. The matching commit of the bank waits on a branch with the name of the app's branch and lands when the app change is merged.

### Checks on the image

CI runs the image with the memory, CPU, user and read-only file system of the production deployment, whose values are repeated in `ci.yml`. After the browser tests it requests every address of the sitemap from the same container. The job also fails when a server file holds a task record or is too large, when a browser file holds server code, and when a prerendered page is larger than Googlebot reads.
