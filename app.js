const STORAGE_KEY = "sadhana-tracker-v1";

const defaultPractices = [
  "Wake before sunrise",
  "Japa / mantra chanting",
  "Meditation",
  "Reading / study",
  "Yoga or physical practice",
  "Seva / helping others",
];

const defaultMembers = [
  { id: crypto.randomUUID(), name: "Aarav", role: "Morning lead", color: "teal" },
  { id: crypto.randomUUID(), name: "Dev", role: "Prayer circle", color: "amber" },
  { id: crypto.randomUUID(), name: "Ishaan", role: "Discipline buddy", color: "rose" },
];

const appState = loadState();
let selectedMemberId = appState.members[0]?.id ?? null;
let selectedDate = new Date();
selectedDate.setHours(12, 0, 0, 0);

const els = {
  todayLabel: document.getElementById("todayLabel"),
  completionRingValue: document.getElementById("completionRingValue"),
  groupCompletion: document.getElementById("groupCompletion"),
  groupMotif: document.getElementById("groupMotif"),
  memberSearch: document.getElementById("memberSearch"),
  memberList: document.getElementById("memberList"),
  selectedMemberName: document.getElementById("selectedMemberName"),
  memberStreak: document.getElementById("memberStreak"),
  memberDoneCount: document.getElementById("memberDoneCount"),
  memberMood: document.getElementById("memberMood"),
  practiceList: document.getElementById("practiceList"),
  notesInput: document.getElementById("notesInput"),
  entryStatus: document.getElementById("entryStatus"),
  totalMembers: document.getElementById("totalMembers"),
  bestStreak: document.getElementById("bestStreak"),
  doneToday: document.getElementById("doneToday"),
  habitScore: document.getElementById("habitScore"),
  historyGrid: document.getElementById("historyGrid"),
  practiceForm: document.getElementById("practiceForm"),
  practiceName: document.getElementById("practiceName"),
  addMemberBtn: document.getElementById("addMemberBtn"),
  memberDialog: document.getElementById("memberDialog"),
  memberForm: document.getElementById("memberForm"),
  memberName: document.getElementById("memberName"),
  memberRole: document.getElementById("memberRole"),
  prevDayBtn: document.getElementById("prevDayBtn"),
  nextDayBtn: document.getElementById("nextDayBtn"),
  todayBtn: document.getElementById("todayBtn"),
  markAllBtn: document.getElementById("markAllBtn"),
};

hydrate();
bindEvents();
render();
registerServiceWorker();

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return {
      practices: [...defaultPractices],
      members: defaultMembers,
      entries: {},
    };
  }

  try {
    const parsed = JSON.parse(raw);
    return {
      practices: Array.isArray(parsed.practices) && parsed.practices.length ? parsed.practices : [...defaultPractices],
      members: Array.isArray(parsed.members) && parsed.members.length ? parsed.members : defaultMembers,
      entries: parsed.entries && typeof parsed.entries === "object" ? parsed.entries : {},
    };
  } catch {
    return {
      practices: [...defaultPractices],
      members: defaultMembers,
      entries: {},
    };
  }
}

function hydrate() {
  if (!appState.members.length) {
    appState.members = defaultMembers;
  }

  const todayKey = dateKey(selectedDate);
  for (const member of appState.members) {
    if (!appState.entries[member.id]) {
      appState.entries[member.id] = {};
    }
    if (!appState.entries[member.id][todayKey]) {
      appState.entries[member.id][todayKey] = createEmptyEntry();
    } else {
      appState.entries[member.id][todayKey] = normalizeEntry(appState.entries[member.id][todayKey]);
    }
  }

  saveState();
}

function bindEvents() {
  els.memberSearch.addEventListener("input", renderMembers);
  els.addMemberBtn.addEventListener("click", () => {
    els.memberForm.reset();
    els.memberDialog.showModal();
    els.memberName.focus();
  });

  els.memberForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = els.memberName.value.trim();
    if (!name) return;

    const role = els.memberRole.value.trim();
    const member = {
      id: crypto.randomUUID(),
      name,
      role: role || "New member",
      color: pickColor(appState.members.length),
    };

    appState.members.unshift(member);
    appState.entries[member.id] = {};
    selectedMemberId = member.id;
    persistAndRender();
    els.memberDialog.close();
  });

  els.practiceForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const practice = els.practiceName.value.trim();
    if (!practice) return;
    appState.practices.push(practice);
    els.practiceName.value = "";
    persistAndRender();
  });

  els.notesInput.addEventListener("input", debounce((event) => {
    updateSelectedEntry((entry) => {
      entry.notes = event.target.value;
    });
  }, 160));

  els.prevDayBtn.addEventListener("click", () => {
    selectedDate = shiftDate(selectedDate, -1);
    render();
  });
  els.nextDayBtn.addEventListener("click", () => {
    selectedDate = shiftDate(selectedDate, 1);
    render();
  });
  els.todayBtn.addEventListener("click", () => {
    selectedDate = startOfDay(new Date());
    render();
  });
  els.markAllBtn.addEventListener("click", () => {
    updateSelectedEntry((entry) => {
      entry.completed = appState.practices.map(() => true);
    });
    render();
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && els.memberDialog.open) {
      els.memberDialog.close();
    }
  });
}

function render() {
  hydrateDayEntryForSelection();
  renderHeader();
  renderMembers();
  renderSelectedMember();
  renderPractices();
  renderStats();
  renderHistory();
}

function renderHeader() {
  const today = new Date();
  els.todayLabel.textContent = today.toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
  const completion = calcGroupCompletion(dateKey(today));
  els.completionRingValue.textContent = `${completion}%`;
  document.documentElement.style.setProperty("--ring-progress", `${completion * 3.6}deg`);
  els.groupCompletion.textContent = `${calcDoneCount(dateKey(today))}/${appState.members.length * appState.practices.length} done`;
  els.groupMotif.textContent = completion >= 80
    ? "Excellent tempo. Keep the current rhythm."
    : completion >= 50
      ? "A solid day. A few more check-ins will close the loop."
      : "Start the circle with one clean practice at a time.";
}

function renderMembers() {
  const query = els.memberSearch.value.trim().toLowerCase();
  els.memberList.innerHTML = "";

  const filtered = appState.members.filter((member) => {
    return !query || `${member.name} ${member.role}`.toLowerCase().includes(query);
  });

  if (!filtered.length) {
    els.memberList.innerHTML = `<div class="subtle">No boys match that search.</div>`;
    return;
  }

  const template = document.getElementById("memberTemplate");
  for (const member of filtered) {
    const node = template.content.firstElementChild.cloneNode(true);
    node.classList.toggle("is-active", member.id === selectedMemberId);
    node.querySelector(".member-card__name").textContent = member.name;
    node.querySelector(".member-card__meta").textContent = member.role;
    node.querySelector(".member-card__badge").textContent = String(getStreak(member.id));
    node.addEventListener("click", () => {
      selectedMemberId = member.id;
      render();
    });
    els.memberList.appendChild(node);
  }
}

function renderSelectedMember() {
  const member = getSelectedMember();
  if (!member) {
    els.selectedMemberName.textContent = "Select a boy";
    els.memberStreak.textContent = "0 days";
    els.memberDoneCount.textContent = "0/0";
    els.memberMood.textContent = "Neutral";
    els.notesInput.value = "";
    els.notesInput.disabled = true;
    return;
  }

  const entry = getSelectedEntry();
  els.selectedMemberName.textContent = member.name;
  els.memberStreak.textContent = `${getStreak(member.id)} days`;
  els.memberDoneCount.textContent = `${entry.completed.filter(Boolean).length}/${appState.practices.length}`;
  els.memberMood.textContent = entry.mood || "Neutral";
  els.notesInput.disabled = false;
  els.notesInput.value = entry.notes || "";
}

function renderPractices() {
  els.practiceList.innerHTML = "";
  const entry = getSelectedEntry();
  const template = document.getElementById("practiceTemplate");

  appState.practices.forEach((practice, index) => {
    const node = template.content.firstElementChild.cloneNode(true);
    const checkbox = node.querySelector("input");
    const label = node.querySelector("span");
    checkbox.checked = Boolean(entry.completed[index]);
    label.textContent = practice;
    checkbox.addEventListener("change", () => {
      updateSelectedEntry((draft) => {
        draft.completed[index] = checkbox.checked;
      });
      render();
    });
    els.practiceList.appendChild(node);
  });
}

function renderStats() {
  const todayKey = dateKey(new Date());
  els.totalMembers.textContent = String(appState.members.length);
  els.bestStreak.textContent = String(Math.max(0, ...appState.members.map((member) => getStreak(member.id))));
  els.doneToday.textContent = String(calcDoneCount(todayKey));
  els.habitScore.textContent = `${calcGroupCompletion(todayKey)}%`;
}

function renderHistory() {
  const days = Array.from({ length: 14 }, (_, index) => shiftDate(new Date(), index - 13));
  els.historyGrid.innerHTML = days
    .map((day) => {
      const key = dateKey(day);
      const completion = calcGroupCompletion(key);
      return `
        <div class="history-cell ${completion ? "is-filled" : ""}" title="${day.toLocaleDateString(undefined, {
          weekday: "short",
          month: "short",
          day: "numeric",
        })}">
          ${completion || "•"}
        </div>
      `;
    })
    .join("");
}

function hydrateDayEntryForSelection() {
  const member = getSelectedMember();
  if (!member) return;
  const key = dateKey(selectedDate);
  if (!appState.entries[member.id]) {
    appState.entries[member.id] = {};
  }
  if (!appState.entries[member.id][key]) {
    appState.entries[member.id][key] = createEmptyEntry();
    saveState();
  } else {
    appState.entries[member.id][key] = normalizeEntry(appState.entries[member.id][key]);
  }
}

function updateSelectedEntry(mutator) {
  const member = getSelectedMember();
  if (!member) return;
  const key = dateKey(selectedDate);
  const entry = getSelectedEntry();
  mutator(entry);
  appState.entries[member.id][key] = normalizeEntry(entry);
  persistAndRender(false);
}

function persistAndRender(shouldRender = true) {
  saveState();
  if (shouldRender) render();
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
  els.entryStatus.textContent = "Saved locally";
}

function getSelectedMember() {
  return appState.members.find((member) => member.id === selectedMemberId) ?? appState.members[0] ?? null;
}

function getSelectedEntry() {
  const member = getSelectedMember();
  if (!member) return createEmptyEntry();
  const key = dateKey(selectedDate);
  if (!appState.entries[member.id]) {
    appState.entries[member.id] = {};
  }
  if (!appState.entries[member.id][key]) {
    appState.entries[member.id][key] = createEmptyEntry();
  }
  return normalizeEntry(appState.entries[member.id][key]);
}

function normalizeEntry(entry) {
  return {
    completed: Array.from({ length: appState.practices.length }, (_, index) => Boolean(entry.completed?.[index])),
    notes: entry.notes || "",
    mood: entry.mood || "Neutral",
  };
}

function createEmptyEntry() {
  return {
    completed: Array.from({ length: appState.practices.length }, () => false),
    notes: "",
    mood: "Neutral",
  };
}

function calcGroupCompletion(key) {
  const total = appState.members.length * appState.practices.length;
  if (!total) return 0;
  return Math.round((calcDoneCount(key) / total) * 100);
}

function calcDoneCount(key) {
  let count = 0;
  for (const member of appState.members) {
    const entry = appState.entries[member.id]?.[key];
    if (!entry) continue;
    count += normalizeEntry(entry).completed.filter(Boolean).length;
  }
  return count;
}

function getStreak(memberId) {
  const entries = appState.entries[memberId] || {};
  let streak = 0;
  let cursor = startOfDay(new Date());

  while (true) {
    const key = dateKey(cursor);
    const entry = entries[key];
    if (!entry) break;
    const normalized = normalizeEntry(entry);
    if (!normalized.completed.length || normalized.completed.some((flag) => !flag)) break;
    streak += 1;
    cursor = shiftDate(cursor, -1);
  }

  return streak;
}

function dateKey(date) {
  return startOfDay(date).toISOString().slice(0, 10);
}

function startOfDay(date) {
  const clone = new Date(date);
  clone.setHours(0, 0, 0, 0);
  return clone;
}

function shiftDate(date, offset) {
  const clone = new Date(date);
  clone.setDate(clone.getDate() + offset);
  clone.setHours(12, 0, 0, 0);
  return clone;
}

function pickColor(index) {
  return ["teal", "amber", "rose", "indigo"][index % 4];
}

function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

