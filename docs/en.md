# Halifax Bus & Ferry

The **next bus and ferry departures** in real time and the **status of the
two harbour ferries** (Alderney and Woodside) near your home in Halifax (Nova
Scotia), in Gladys.

Unofficial integration: it is not affiliated with, nor endorsed by, Halifax
Transit or the Halifax Regional Municipality. It carries no logo of theirs:
the Open Government Licence – Halifax grants no right to the names, crests,
logos or other official marks of the municipality. "Halifax" in the device
names is the city.

**Contains information licenced under the Open Government Licence—Halifax**
([the licence](https://data-hrm.hub.arcgis.com/pages/open-data-licence)).

It was tested against the live feeds of the municipality, never in a real
home: tell us on the Gladys forum how it behaves for you.

## Get started in 3 steps

No technical knowledge is needed, and no account: there is **nothing to
create, no key**.

1. **Check the address of your house in Gladys**: _Settings → Houses_. The
   house must have a position on the map. The integration uses it to find the
   stops near you. The position stays in your Gladys.
2. **Install the integration** from the integration catalog, and accept the
   access to the house location. Open its configuration page and press
   **Save**, without filling anything in.
3. Open the **Discover** tab of the integration. The 3 stops closest to your
   home are offered there, with their name and the direction of their routes,
   e.g. "Halifax – Lemarchant St Before University Ave (10A → …)", as well as
   the **Halifax – Ferries** device. Press **Add** on each one you want.

That's it. You now get the **next departures** at each stop and the status of
the ferries.

The message at the top of the configuration page tells you what to do next.
For example: "Ready: 3 stops and the lines to add. Open the Discover tab…".
Once the devices are added, it ends with the attribution the data licence
asks for.

Device names start with **Halifax –**, so they are easy to find in the device
list of Gladys. You can rename them freely in Gladys.

### Showing the departures on the dashboard

1. Open the dashboard, then press **Edit**.
2. Add a widget and choose **Halifax departures**.
3. Choose the stop, then save.

The **Ferry status** widget is added the same way.

Departures tracked in real time are green. Scheduled times carry a **~** and
are grey: "~12 min" means "scheduled in 12 minutes". When something is missing
from the list, the card says it under the departures.

## Where the departures come from

- **Buses and ferries**: the real-time predictions of the municipality
  (GTFS-Realtime, open, no key, HTTPS), read once a minute for all your stops
  at once. They are rebuilt about every 15 seconds; at the shortest interval
  (30 seconds) the integration reads them about every 30 seconds, never more
  often than every 26 seconds.
- **Departures not announced yet**: the municipality announces most buses about
  20 minutes before they leave their first stop, and few of them an hour before. The
  others come from the **timetable** of the stop (grey, with a **~**). A bus shows once: as soon as it is tracked, its
  prediction replaces the scheduled time. A bus late to leave its first stop goes
  off the list 30 seconds after its scheduled time, and comes back once the municipality
  tracks it. A cancelled trip, a bus gone by early and a bus ending its trip at
  your stop are not shown.
- **The ferries are not tracked live**: their departures come from the timetable (**~**),
  even when a crossing is late or cancelled. Look at the **Ferry status** too, and in a
  scene use "Departure approaching (choice)" with "Also scheduled, not tracked".
- **The timetable, the directions** (with the headsign the feed gives each trip)
  **and the stop descriptions** come from
  Transitous, a free community service. Each of your stops asks it once every
  half hour (48 requests a day), a terminal with several bays, such as Bridge Terminal
  (10001), twice (96); a stop with a route filter at a busy terminal
  asks up to three times more, to find a rare route. The suggested stops and
  those you search are asked about once a day. A restart of the integration asks
  again.
- **If the timetable does not answer**, or does not cover today, the tracked
  buses still show, with "(incomplete list)" in the summary. If no tracked bus is
  coming either, the stop says that the departures are unknown, never a wrong "no
  departure". The timetable is asked again a few minutes later, then ever less often while
  the failure lasts (6 hours apart at most). A stop refused while the others are
  answered is asked again after 5 minutes, then 10, 20 and 30.
- **Ferry status**: the service alerts of the municipality, read every 2
  minutes.

When the server answers with an error, is overloaded (HTTP 429, 5xx) or does not
answer, the integration leaves it alone for a minute, then 2, 4… up to 6 hours,
or longer if the server asks for it (`Retry-After`, capped at 6 hours). This
pause survives a restart of the integration. One failed read changes nothing on
the devices; after about 3 minutes (3 failed reads in a row at least), they show
999 and an empty route (stops), `Unknown` (ferries) and “No data right now” in
the summary, and the status line of the integration says when the next try is,
until the next good read. A line that went down or came back meanwhile starts
its scenes at that read. After more than 5 minutes, “Departure approaching” does
not announce late the thresholds crossed meanwhile. The widgets and the scene
actions say it too.

**The feeds may be withdrawn.** The municipality may add, delete or modify its
data sets without notice, or restrict access to them. If a feed disappears (HTTP
404 or 410, a web page or an error document served in its place, a redirect
loop) or is refused (HTTP 401 or 403), the devices show 999 / `Unknown` after
about 3 minutes, never the last departures, and the status line says the feed is
gone or refused, with the link to the open data page. The integration then reads
it again after 5 minutes, 10, 30, then once an hour, until it comes back. Watch
the updates of this integration then.

**A stopped feed.** If the real-time feed has not been updated for over 30
minutes, no departure is shown and the stops fail with a message (999 after
about 3 minutes). At night, a feed without any trip is normal: the stops show
the timetable.

## Watching other stops (work, school…)

For a stop far from home:

1. At the bottom of the configuration page, press **Find a stop**. Type a
   street, a terminal or the stop number, e.g. "Spring Garden" or "Quinpool
   Beech".
2. The answer lists the stops with their number and the direction of their
   routes, e.g. `8331 — Spring Garden Rd Before Queen St (1 → …)`.
3. Copy the number (`8331`) in **Stops**, save, then add the stop in the
   **Discover** tab.

The number is the four-digit one written on the stop sign, also at the end of
the stop name in the timetables ("… (8331)"). Each bay of a terminal has its
own number (Bridge Terminal Bay 1 is `7601`); the terminal itself has one too,
which covers all its bays (`10001` for Bridge Terminal). The ferry stops are
`1073` (Halifax), `1074` (Alderney) and `1075` (Woodside).

### Going further

The **Stops** field accepts several numbers separated by commas, a route
filter after `@` and a name after `:`.

| Entry                | Meaning                             |
| -------------------- | ----------------------------------- |
| `8331`               | every route calling at stop 8331    |
| `8331@1`             | route 1 only                        |
| `8331@1\|10A`        | routes 1 and 10A                    |
| `8331@1:Bus to work` | route 1, displayed as "Bus to work" |
| `10001`              | Bridge Terminal, every bay          |
| `1074`               | the Alderney ferry stop             |
| `7144`               | Lemarchant St Before University Ave |

Routes are named by their number, as signed: `1`, `10A`, `320`. The ferries
are `Alderney Ferry` and `Woodside Ferry`.

## What each device holds

**Stop:**

- **Next departure**, **Departure 2**…: the minutes to wait, for a tracked bus or
  else a scheduled one. 999 means no departure in the next 16 hours, neither
  tracked nor in the timetable, or no data right now (the summary tells which).
- **Next departure route**…: the route ("1", "10A", "Alderney Ferry").
- **Next departures**: a summary, e.g. `1 3 min · 10A ~25 min` ("~": scheduled,
  not tracked).

**Ferries:** for each ferry (Alderney, Woodside), a **status** (`Normal`,
`Disrupted`, `Notice` or `Unknown`) and the **message** of the alert. An
alert about the whole route with no service, reduced service or major delays
is a disruption; any other announcement is a notice. Most alerts of the feed
name a route and a stop (a stop closed for construction, a detour). A ferry
stops only at its two terminals, so an alert naming a ferry and one of its
terminals counts like an alert on the whole ferry: a disruption when its
effect is no service, reduced service or major delays, or when its text says
the crossings are cancelled or suspended ("cancelled", "canceled",
"cancellations", "suspended", "no service", "not running"); a notice
otherwise, or when it says the service is back ("service has resumed"). When one text
speaks of both ferries, each one is read from its own sentences. An alert
that names neither a route nor a stop counts for the ferry its text names, or for
both when it only says "ferry". `Unknown`: the alerts feed is more than 10 minutes old (its
message says so; from the third read in a row, the status line too), or has
not been read for a while. Read on 2026-12-20, the feed held no ferry alert:
how the municipality announces a ferry cancelled for the weather has not been
seen yet.

## Scenes

**Triggers:**

- **Departure approaching**: a bus **tracked live** gets under 1, 2, 3, 5, 10 or
  15 minutes. Example: "when the 1 is 5 minutes away, turn the hall light on".
  The scenes you already have keep working, without any change.
- **Departure approaching (choice)**: the same, with one more choice, **Departures
  that count**. "Tracked live only", the initial setting, is the trigger above.
  "Also scheduled, not tracked" counts the times marked **~** too: the scene may
  then start for a bus that comes much later, or that has gone by early.
- For both:
  - A bus starts the scene once per passage for a given number of minutes, even
    when its time swings, or when it is first scheduled, then tracked (restarting the
    integration forgets it). If Gladys refuses the event, it is sent once more, at
    the next read, if it still holds.
  - A bus already under that number of minutes when it comes on the list does not
    start the scene, nor does a bus that has already left.
  - When the municipality stops tracking a bus on its approach, its scheduled time counts
    again for "Also scheduled, not tracked", if the bus was within 2 minutes of it.
  - **Route**: write it exactly as the board shows it, capitals included (`1`,
    `10A`). "10a" never starts the scene.
  - The scene gets the stop, the route, the minutes, **Tracked live** (yes/no) and
    **Tracked or scheduled** (in words).
- **Line status changed**: a ferry is disrupted, gets back to normal, or
  receives a notice. Example: "if the Alderney ferry is disrupted, send me a
  message".

**Actions:**

- **Read the next departures**: e.g. a message every morning "Your 1 comes in
  {{minutes}} minutes ({{timing}})". It gives the first departure even when it is
  only scheduled: **Tracked live** and **Tracked or scheduled** say so, **Following
  one tracked live** says it for the one after. The action fails, rather than answer
  "0 departure", when the list may miss the route asked for.
- **Read a line status**: returns the status, the Halifax message and `normal`
  (true or false).

## Troubleshooting

| Message or symptom                                                         | What to do                                                                                                                                                                               |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "set the address of your house"                                            | _Settings → Houses_: place the house on the map, then save the configuration of the integration again.                                                                                   |
| "Gladys did not share the location of your house"                          | Reinstall the integration and accept the location access, or type stop numbers.                                                                                                          |
| Nothing in the Discover tab                                                | Read the message of the configuration page: it says what is missing.                                                                                                                     |
| "Stop … is not in the Halifax stop list"                                   | Check the number on the sign. A brand new stop comes with the next version of the integration.                                                                                           |
| "Halifax did not answer well lately: next try in …"                        | Nothing to do: the integration tries again by itself at that time; the devices show 999 / `Unknown`.                                                                                     |
| "The Halifax open data feed is gone"                                       | The municipality withdrew or moved the feed: watch the updates of this integration.                                                                                                      |
| "The Halifax open data server refuses the feed"                            | The municipality restricted access to the feed: watch the updates of this integration.                                                                                                   |
| "…has not been updated for … min"                                          | The municipality's feed has stopped: nothing to do, the devices come back with it.                                                                                                       |
| "(incomplete list)", "The timetable service (Transitous) is not answering" | Nothing to do: the tracked buses still show. The timetable is asked again, ever less often while the failure lasts (6 hours apart at most).                                              |
| "…is not dated" or "…not been updated", for days                           | Check the clock of the machine that runs Gladys: 30 minutes ahead make a fresh feed look stopped, 5 minutes behind a feed of the future.                                                 |
| A stop stays at 999                                                        | No departure in the next 16 hours, or a route filter matching no route of the stop. At Bridge Terminal and Mumford Terminal, a filter on a rare route only sees the next 5 hours or so.  |
| The "Departure approaching" scene does not start                           | The bus was not tracked live (**~**): use "Departure approaching (choice)" and choose "Also scheduled, not tracked". Or the **Route** is not written as on the board (`10A`, not `10a`). |

## Privacy, data and licences

- The house location is only used to look the nearby stops up, in the stop
  list shipped with the integration: it is sent nowhere.
- Data: the static GTFS of Halifax Transit (the stop list, updated with every
  version), the real time and the service alerts, published by the Halifax
  Regional Municipality on its
  [open data hub](https://data-hrm.hub.arcgis.com/pages/open-data-downloads#halifax_transit).
  **Contains information licenced under the Open Government Licence—Halifax**
  ([licence](https://data-hrm.hub.arcgis.com/pages/open-data-licence):
  worldwide, royalty-free, perpetual). The data comes "as is", without any
  guarantee from the municipality.
- Halifax Transit is or may be a name and mark of the Halifax Regional Municipality;
  this integration is unofficial, not affiliated with nor endorsed by Halifax
  Transit or the municipality.
- Timetable, directions and stop descriptions: [Transitous](https://transitous.org/sources/),
  a free community service, from the Halifax Transit data.
- Integration code: Apache 2.0 licence.
