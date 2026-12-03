// MartFloor — Dynamic Interactive Controller
(function () {
  const DATA = window.VINYL_DATA;
  if (!DATA) return;

  const state = {
    heroIndex: 0,
    heroTimer: null,
    catalogFilter: "all",
    toneFilter: "all",
    searchQuery: "",
    projectFilter: "all",
    activeCompareIds: [
      "karmeen-dajulong",
      "karmeen-galaxy",
      "tarkett-somplan-380",
      "tarkett-somplan-100",
      "tarkett-somplan-sd"
    ],
    specGroup: "all",
    diffOnly: false,
    selectedSamples: new Set(["km-8471", "tk-380-021"]),
    activeLightboxIndex: 0,
    filteredProjects: [...DATA.projects]
  };

  // Helpers
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const getCollection = (id) => DATA.collections.find((c) => c.id === id);
  const getSwatch = (id) => DATA.swatches.find((s) => s.id === id);

  let toastTimer = null;
  function showToast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
  }

  // =========================================================================
  // 1. Header Scroll State, Progress Bar & Mobile Drawer
  // =========================================================================
  function initNavigation() {
    const header = $("#siteHeader");
    const progress = $("#scrollProgress");
    const navLinks = $$(".nav-links a");
    const sections = ["brands", "catalog", "projects", "specs", "contact"]
      .map((id) => document.getElementById(id))
      .filter(Boolean);

    const floatingDock = $(".floating-contact");
    const contactSection = document.getElementById("contact");

    const onScroll = () => {
      const y = window.scrollY;
      header.classList.toggle("scrolled", y > 40);
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.width = maxScroll > 0 ? `${Math.min(100, (y / maxScroll) * 100)}%` : "0%";

      if (floatingDock) {
        const pastHero = y > window.innerHeight * 0.65;
        const nearContact = contactSection ? y + window.innerHeight > contactSection.offsetTop + 260 : false;
        floatingDock.classList.toggle("visible", pastHero && !nearContact);
      }

      let currentId = "";
      for (const sec of sections) {
        if (y >= sec.offsetTop - 160) currentId = sec.id;
      }
      navLinks.forEach((a) => {
        a.classList.toggle("active", a.getAttribute("href") === `#${currentId}`);
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    // Mobile drawer
    const drawer = $("#mobileDrawer");
    $("#mobileMenuBtn").addEventListener("click", () => drawer.classList.add("open"));
    $("#closeMobileDrawer").addEventListener("click", () => drawer.classList.remove("open"));
    $$(".drawer-link", drawer).forEach((link) => {
      link.addEventListener("click", () => drawer.classList.remove("open"));
    });

    // Quick brand & footer jumps
    $$("[data-jump-brand]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setCatalogFilter(`brand:${btn.dataset.jumpBrand}`);
        document.getElementById("catalog").scrollIntoView({ behavior: "smooth" });
      });
    });

    $$("[data-jump-filter]").forEach((link) => {
      link.addEventListener("click", () => {
        setCatalogFilter(link.dataset.jumpFilter);
      });
    });

    $("#openTrayBtn").addEventListener("click", () => {
      document.getElementById("contact").scrollIntoView({ behavior: "smooth" });
    });
  }

  // =========================================================================
  // 2. Hero Cinematic Slideshow
  // =========================================================================
  function initHero() {
    const stack = $("#heroBgStack");
    const thumbs = $("#heroThumbs");

    stack.innerHTML = DATA.heroSlides
      .map(
        (s, i) => `
        <div class="hero-slide ${i === 0 ? "active" : ""}" data-slide="${i}">
          <img src="${s.image}" alt="${s.badge}" />
        </div>`
      )
      .join("");

    thumbs.innerHTML = DATA.heroSlides
      .map(
        (s, i) => `
        <button class="slide-thumb ${i === 0 ? "active" : ""}" data-slide-btn="${i}" type="button" aria-label="${s.badge}">
          <img src="${s.image}" alt="${s.badge}" />
        </button>`
      )
      .join("");

    const goToSlide = (idx) => {
      state.heroIndex = (idx + DATA.heroSlides.length) % DATA.heroSlides.length;
      const slide = DATA.heroSlides[state.heroIndex];

      $$(".hero-slide", stack).forEach((el, i) => el.classList.toggle("active", i === state.heroIndex));
      $$(".slide-thumb", thumbs).forEach((el, i) => {
        el.classList.remove("active");
        if (i === state.heroIndex) {
          void el.offsetWidth; // restart progress animation
          el.classList.add("active");
        }
      });

      const titleEl = $("#heroTitle");
      const subEl = $("#heroSubtitle");
      titleEl.style.opacity = "0";
      titleEl.style.transform = "translateY(8px)";
      subEl.style.opacity = "0";

      setTimeout(() => {
        $("#heroBadge").textContent = slide.badge;
        titleEl.innerHTML = slide.title.replace("—", '— <span class="editorial-italic">') + (slide.title.includes("—") ? "</span>" : "");
        subEl.textContent = slide.subtitle;
        $("#heroSlideTag").textContent = slide.tag;
        $("#heroSlideCounter").textContent = `0${state.heroIndex + 1} / 0${DATA.heroSlides.length}`;
        titleEl.style.opacity = "1";
        titleEl.style.transform = "translateY(0)";
        subEl.style.opacity = "1";
      }, 180);
    };

    const startAuto = () => {
      clearInterval(state.heroTimer);
      state.heroTimer = setInterval(() => goToSlide(state.heroIndex + 1), 6000);
    };

    thumbs.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-slide-btn]");
      if (!btn) return;
      goToSlide(Number(btn.dataset.slideBtn));
      startAuto();
    });

    startAuto();
  }

  // =========================================================================
  // 3. Interactive Product Swatch Catalog
  // =========================================================================
  function setCatalogFilter(filterValue) {
    state.catalogFilter = filterValue;
    $$("#collectionTabs .filter-tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.filter === filterValue);
    });
    renderCatalog();
  }

  function renderCatalog() {
    const grid = $("#swatchGrid");
    const banner = $("#collectionBanner");
    const q = state.searchQuery.trim().toLowerCase();

    // Update dynamic collection banner if a specific collection is selected
    if (state.catalogFilter.startsWith("col:")) {
      const col = getCollection(state.catalogFilter.slice(4));
      if (col) {
        banner.innerHTML = `
          <div>
            <h3>${col.fullName} · ${col.rollSpec}</h3>
            <p>${col.tagline}</p>
          </div>
          <div class="collection-banner-chips">
            ${col.highlights.map((h) => `<span class="banner-chip">${h}</span>`).join("")}
            <a href="${col.catalogUrl}" target="_blank" class="btn btn-gold" style="padding:7px 14px;font-size:0.78rem;">Catalogue PDF ↗</a>
          </div>
        `;
        banner.classList.add("visible");
      }
    } else {
      banner.classList.remove("visible");
    }

    const filtered = DATA.swatches.filter((sw) => {
      if (state.catalogFilter.startsWith("brand:") && sw.brand !== state.catalogFilter.slice(6)) return false;
      if (state.catalogFilter.startsWith("col:") && sw.collectionId !== state.catalogFilter.slice(4)) return false;
      if (state.toneFilter !== "all" && sw.tone !== state.toneFilter) return false;
      if (q) {
        const hay = `${sw.code} ${sw.name} ${sw.viName} ${sw.brand} ${sw.collectionName} ${sw.badge} ${sw.application}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    $("#catalogResultInfo").innerHTML = `Hiển thị <strong>${filtered.length}</strong> / ${DATA.swatches.length} mã sản phẩm`;

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div style="grid-column:1/-1;text-align:center;padding:56px 24px;background:var(--white);border-radius:var(--radius-lg);border:1px dashed var(--stone-300);">
          <p style="font-weight:700;color:var(--navy-900);margin-bottom:6px;">Không tìm thấy mã màu phù hợp</p>
          <p style="font-size:0.88rem;color:var(--ink-500);margin-bottom:16px;">Hãy thử chọn lại tông màu hoặc xóa từ khóa tìm kiếm.</p>
          <button type="button" class="btn btn-outline" id="resetCatalogBtn">Xem tất cả 22 mã màu</button>
        </div>`;
      $("#resetCatalogBtn").addEventListener("click", () => {
        state.searchQuery = "";
        state.toneFilter = "all";
        $("#swatchSearch").value = "";
        $$("#tonePills .tone-btn").forEach((b) => b.classList.toggle("active", b.dataset.tone === "all"));
        setCatalogFilter("all");
      });
      return;
    }

    grid.innerHTML = filtered
      .map((sw) => {
        const isSel = state.selectedSamples.has(sw.id);
        return `
        <article class="swatch-card" data-swatch-id="${sw.id}">
          <div class="swatch-media" data-open-swatch="${sw.id}">
            <img src="${sw.image}" alt="${sw.brand} ${sw.collectionName} ${sw.code}" loading="lazy" />
            <div class="swatch-top-badges">
              <span class="brand-tag ${sw.brand.toLowerCase()}">${sw.brand}</span>
              <span class="tech-badge">${sw.badge}</span>
            </div>
            <span class="swatch-zoom-hint">Soi vân &amp; mô phỏng sàn</span>
          </div>
          <div class="swatch-body">
            <div class="swatch-meta-row">
              <span class="swatch-collection">${sw.collectionName}</span>
              <span class="swatch-code">${sw.code}</span>
            </div>
            <h3 class="swatch-name">${sw.viName}</h3>
            <div class="swatch-spec-line">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/></svg>
              <span>${sw.specShort}</span>
            </div>
            <div class="swatch-actions">
              <button class="btn-card-detail" type="button" data-open-swatch="${sw.id}">Chi tiết kỹ thuật</button>
              <button class="btn-card-sample ${isSel ? "selected" : ""}" type="button" data-toggle-sample="${sw.id}">
                ${isSel ? "✓ Đã chọn" : "+ Mẫu"}
              </button>
            </div>
          </div>
        </article>`;
      })
      .join("");
  }

  function initCatalog() {
    $("#collectionTabs").addEventListener("click", (e) => {
      const btn = e.target.closest(".filter-tab");
      if (!btn) return;
      setCatalogFilter(btn.dataset.filter);
    });

    $("#tonePills").addEventListener("click", (e) => {
      const btn = e.target.closest(".tone-btn");
      if (!btn) return;
      state.toneFilter = btn.dataset.tone;
      $$("#tonePills .tone-btn").forEach((b) => b.classList.toggle("active", b === btn));
      renderCatalog();
    });

    $("#swatchSearch").addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      renderCatalog();
    });

    $("#swatchGrid").addEventListener("click", (e) => {
      const sampleBtn = e.target.closest("[data-toggle-sample]");
      if (sampleBtn) {
        toggleSample(sampleBtn.dataset.toggleSample);
        return;
      }
      const openTrigger = e.target.closest("[data-open-swatch]");
      if (openTrigger) {
        openSwatchModal(openTrigger.dataset.openSwatch);
      }
    });

    renderCatalog();
  }

  // =========================================================================
  // 4. Swatch Detail & Tiled Floor Preview Modal
  // =========================================================================
  function openSwatchModal(swatchId) {
    const sw = getSwatch(swatchId);
    if (!sw) return;
    const col = getCollection(sw.collectionId);
    const isSel = state.selectedSamples.has(sw.id);

    const container = $("#swatchModalContent");
    container.innerHTML = `
      <div class="swatch-modal-visual">
        <div class="swatch-preview-stage" id="swatchPreviewStage">
          <img src="${sw.image}" alt="${sw.viName}" />
          <div class="swatch-tiled-floor" style="background-image:url('${sw.image}')"></div>
          <div class="swatch-room-overlay">
            <span class="swatch-room-badge">Mô phỏng mặt sàn lát rộng (tỷ lệ thực)</span>
          </div>
        </div>

        <div class="preview-mode-switch">
          <button type="button" class="preview-mode-btn active" data-preview-mode="macro">Cận cảnh bề mặt vân</button>
          <button type="button" class="preview-mode-btn" data-preview-mode="tiled">Mô phỏng lát diện rộng</button>
        </div>

        <div style="font-size:0.8rem;color:var(--ink-500);line-height:1.5;">
          <strong>Gợi ý ứng dụng:</strong> ${sw.application}.
        </div>
      </div>

      <div class="swatch-modal-info">
        <div>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
            <span class="brand-tag ${sw.brand.toLowerCase()}">${sw.brand}</span>
            <span class="swatch-code">${sw.collectionName} · ${sw.code}</span>
          </div>
          <h3 style="font-size:1.5rem;font-weight:800;color:var(--navy-900);line-height:1.25;">${sw.viName}</h3>
          <p style="font-size:0.88rem;color:var(--ink-500);margin-top:4px;">${sw.name} — ${col.tagline}</p>
        </div>

        <div class="modal-specs-grid">
          <div class="mini-spec"><span>Quy cách cuộn</span><strong>${col.specs.dimension}</strong></div>
          <div class="mini-spec"><span>Độ dày tổng</span><strong>${col.specs.thickness}</strong></div>
          <div class="mini-spec"><span>Xử lý bề mặt</span><strong>${col.specs.surface}</strong></div>
          <div class="mini-spec"><span>Chịu mài mòn</span><strong>${col.specs.abrasion}</strong></div>
          <div class="mini-spec"><span>Chống cháy</span><strong>${col.specs.fire}</strong></div>
          <div class="mini-spec"><span>Chống trượt</span><strong>${col.specs.slip}</strong></div>
          <div class="mini-spec"><span>Kháng khuẩn</span><strong>${col.specs.bacteria}</strong></div>
          <div class="mini-spec"><span>Phát thải VOC</span><strong>${col.specs.voc}</strong></div>
        </div>

        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:auto;padding-top:10px;">
          <button type="button" class="btn ${isSel ? "btn-outline" : "btn-primary"}" id="modalSampleToggleBtn" style="flex:1;">
            ${isSel ? "✓ Đã có trong Khay Mẫu (Bỏ chọn)" : "+ Thêm Vào Khay Nhận Mẫu Thực Tế"}
          </button>
          <a href="${col.catalogUrl}" target="_blank" class="btn btn-outline">Tải PDF Gốc ↗</a>
        </div>
      </div>
    `;

    // Mode toggle inside modal
    const stage = $("#swatchPreviewStage", container);
    $$(".preview-mode-btn", container).forEach((btn) => {
      btn.addEventListener("click", () => {
        $$(".preview-mode-btn", container).forEach((b) => b.classList.toggle("active", b === btn));
        stage.classList.toggle("tiled", btn.dataset.previewMode === "tiled");
      });
    });

    $("#modalSampleToggleBtn", container).addEventListener("click", () => {
      toggleSample(sw.id);
      openSwatchModal(sw.id); // refresh button state
    });

    const modal = $("#swatchModal");
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
  }

  function closeModals() {
    ["#swatchModal", "#projectModal"].forEach((id) => {
      const m = $(id);
      m.classList.remove("open");
      m.setAttribute("aria-hidden", "true");
    });
  }

  // =========================================================================
  // 5. Dynamic Project Gallery & Lightbox
  // =========================================================================
  function renderProjects() {
    const grid = $("#projectGrid");
    state.filteredProjects =
      state.projectFilter === "all"
        ? [...DATA.projects]
        : DATA.projects.filter((p) => p.category === state.projectFilter);

    grid.innerHTML = state.filteredProjects
      .map((p, idx) => {
        const spanClass =
          state.projectFilter === "all"
            ? p.span === "tall"
              ? "span-tall"
              : p.span === "wide"
              ? "span-wide"
              : ""
            : idx === 0
            ? "span-tall"
            : "";

        return `
        <article class="project-card ${spanClass}" data-project-idx="${idx}">
          <img src="${p.image}" alt="${p.title}" loading="lazy" />
          <div class="project-card-overlay">
            <div class="project-top-row">
              <span class="project-cat-badge">${p.categoryLabel}</span>
              <span class="project-expand-icon" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>
              </span>
            </div>
            <div class="project-bottom">
              <h3 class="project-title">${p.title}</h3>
              <p class="project-material">${p.material}</p>
              <div class="project-tech-list">
                ${p.techniques.slice(0, 2).map((t) => `<span class="project-tech-chip">${t}</span>`).join("")}
              </div>
            </div>
          </div>
        </article>`;
      })
      .join("");
  }

  function openProjectLightbox(index) {
    const list = state.filteredProjects;
    if (!list.length) return;
    state.activeLightboxIndex = (index + list.length) % list.length;
    const p = list[state.activeLightboxIndex];

    $("#lightboxImg").src = p.image;
    $("#lightboxImg").alt = p.title;

    const recSwatches = p.recommendedSwatches.map(getSwatch).filter(Boolean);

    $("#lightboxDetails").innerHTML = `
      <div>
        <span class="project-cat-badge" style="display:inline-block;margin-bottom:12px;">${p.categoryLabel} · ${state.activeLightboxIndex + 1}/${list.length}</span>
        <h3 style="font-size:1.38rem;font-weight:800;line-height:1.28;margin-bottom:10px;">${p.title}</h3>
        <p style="font-size:0.86rem;color:var(--brass-400);font-weight:600;margin-bottom:12px;">${p.location}</p>
        <p style="font-size:0.9rem;color:rgba(255,255,255,0.8);line-height:1.68;">${p.description}</p>
      </div>

      <div>
        <div style="font-size:0.74rem;text-transform:uppercase;letter-spacing:0.12em;color:rgba(255,255,255,0.54);margin-bottom:8px;font-weight:700;">Kỹ thuật thi công áp dụng</div>
        <div class="project-tech-list">
          ${p.techniques.map((t) => `<span class="project-tech-chip" style="padding:5px 10px;font-size:0.78rem;">✓ ${t}</span>`).join("")}
        </div>
      </div>

      <div>
        <div style="font-size:0.74rem;text-transform:uppercase;letter-spacing:0.12em;color:rgba(255,255,255,0.54);margin-bottom:10px;font-weight:700;">Mã vật liệu gợi ý tương đồng</div>
        <div class="lightbox-rec-list">
          ${recSwatches
            .map(
              (sw) => `
            <div class="lightbox-rec-item" data-lightbox-swatch="${sw.id}">
              <img src="${sw.image}" alt="${sw.viName}" />
              <div style="flex:1;">
                <div style="font-size:0.84rem;font-weight:700;color:var(--white);">${sw.brand} ${sw.collectionName} ${sw.code}</div>
                <div style="font-size:0.76rem;color:rgba(255,255,255,0.68);">${sw.viName}</div>
              </div>
              <span style="font-size:0.76rem;color:var(--brass-400);font-weight:600;">Xem →</span>
            </div>`
            )
            .join("")}
        </div>
      </div>
    `;

    $$("[data-lightbox-swatch]", $("#lightboxDetails")).forEach((el) => {
      el.addEventListener("click", () => {
        closeModals();
        setTimeout(() => openSwatchModal(el.dataset.lightboxSwatch), 180);
      });
    });

    const modal = $("#projectModal");
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
  }

  function initProjects() {
    $("#projectTabs").addEventListener("click", (e) => {
      const btn = e.target.closest(".filter-tab");
      if (!btn) return;
      state.projectFilter = btn.dataset.projectFilter;
      $$("#projectTabs .filter-tab").forEach((b) => b.classList.toggle("active", b === btn));
      renderProjects();
    });

    $("#projectGrid").addEventListener("click", (e) => {
      const card = e.target.closest("[data-project-idx]");
      if (!card) return;
      openProjectLightbox(Number(card.dataset.projectIdx));
    });

    $("#lightboxPrev").addEventListener("click", () => openProjectLightbox(state.activeLightboxIndex - 1));
    $("#lightboxNext").addEventListener("click", () => openProjectLightbox(state.activeLightboxIndex + 1));

    renderProjects();
  }

  // =========================================================================
  // 6. Technical Comparison Matrix
  // =========================================================================
  function renderCompareToggles() {
    const wrap = $("#compareColToggles");
    wrap.innerHTML = DATA.collections
      .map((col) => {
        const active = state.activeCompareIds.includes(col.id);
        return `
        <button type="button" class="col-toggle ${col.brand.toLowerCase()} ${active ? "active" : ""}" data-col-toggle="${col.id}">
          <span class="dot"></span>
          <span>${col.brand} ${col.name}</span>
        </button>`;
      })
      .join("");
  }

  function renderCompareTable() {
    const table = $("#compareTable");
    const cols = DATA.collections.filter((c) => state.activeCompareIds.includes(c.id));
    const rows = DATA.specRows.filter((r) => state.specGroup === "all" || r.group === state.specGroup);

    const headHtml = `
      <thead>
        <tr>
          <th>Thông số kỹ thuật</th>
          ${cols
            .map(
              (c) => `
            <th>
              <small>${c.brand}</small>
              ${c.name}
            </th>`
            )
            .join("")}
        </tr>
      </thead>`;

    const bodyRows = rows
      .map((row) => {
        const values = cols.map((c) => c.specs[row.key] || "—");
        const isDiff = new Set(values).size > 1;
        if (state.diffOnly && !isDiff) return "";
        return `
        <tr class="${isDiff && state.diffOnly ? "is-diff" : ""}">
          <th>${row.label}</th>
          ${values.map((v) => `<td>${v}</td>`).join("")}
        </tr>`;
      })
      .filter(Boolean)
      .join("");

    table.innerHTML = `${headHtml}<tbody>${
      bodyRows || `<tr><td colspan="${cols.length + 1}" style="text-align:center;padding:28px;color:rgba(255,255,255,0.6);">Các dòng đang chọn có thông số giống nhau trong nhóm tiêu chí này.</td></tr>`
    }</tbody>`;
  }

  function initComparison() {
    renderCompareToggles();
    renderCompareTable();

    $("#compareColToggles").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-col-toggle]");
      if (!btn) return;
      const id = btn.dataset.colToggle;
      if (state.activeCompareIds.includes(id)) {
        if (state.activeCompareIds.length <= 2) {
          showToast("Cần giữ tối thiểu 2 dòng sản phẩm để so sánh.");
          return;
        }
        state.activeCompareIds = state.activeCompareIds.filter((x) => x !== id);
      } else {
        state.activeCompareIds.push(id);
      }
      renderCompareToggles();
      renderCompareTable();
    });

    $("#specGroupTabs").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-spec-group]");
      if (!btn) return;
      state.specGroup = btn.dataset.specGroup;
      $$("#specGroupTabs .spec-group-btn").forEach((b) => b.classList.toggle("active", b === btn));
      renderCompareTable();
    });

    $("#diffOnlyToggle").addEventListener("change", (e) => {
      state.diffOnly = e.target.checked;
      renderCompareTable();
    });
  }

  // =========================================================================
  // 7. Interactive Roll & Material Estimator
  // =========================================================================
  function initEstimator() {
    const colSel = $("#estCollection");
    const areaInput = $("#estArea");
    const wasteSel = $("#estWaste");

    const compute = () => {
      const col = getCollection(colSel.value) || DATA.collections[1];
      const rawArea = Math.max(1, Number(areaInput.value) || 0);
      const waste = Number(wasteSel.value) || 0.08;
      const totalWithWaste = rawArea * (1 + waste);
      const rolls = Math.ceil(totalWithWaste / col.rollArea);
      const supplied = rolls * col.rollArea;
      const weldRod = Math.round(totalWithWaste * 0.6);
      const glue = Math.round(totalWithWaste * 0.3);

      $("#estRolls").textContent = `${rolls} cuộn`;
      $("#estTotalArea").textContent = `${totalWithWaste.toFixed(1).replace(".", ",")} m²`;
      $("#estRollSpec").textContent = `${col.rollSpec} (${col.rollArea} m²)`;
      $("#estSuppliedArea").textContent = `${supplied.toLocaleString("vi-VN")} m²`;
      $("#estWeldRod").textContent = `~${weldRod.toLocaleString("vi-VN")} mét dài`;
      $("#estGlue").textContent = `~${glue.toLocaleString("vi-VN")} kg`;
      return { col, rawArea, totalWithWaste, rolls };
    };

    [colSel, areaInput, wasteSel].forEach((el) => el.addEventListener("input", compute));
    compute();

    $("#applyEstimateBtn").addEventListener("click", () => {
      const res = compute();
      $("#reqArea").value = `${res.rawArea} m² (${res.rolls} cuộn ${res.col.fullName})`;
      $("#reqNote").value = `Dự toán hệ thống: ${res.col.fullName} — Diện tích ${res.rawArea} m², đề xuất ${res.rolls} cuộn nguyên (${res.col.rollSpec}). Mong nhận báo giá vật tư & thi công trọn gói.`;
      document.getElementById("contact").scrollIntoView({ behavior: "smooth" });
      showToast("Đã chuyển thông số dự toán vào biểu mẫu yêu cầu báo giá!");
    });
  }

  // =========================================================================
  // 8. Sample Tray & Consultation Form
  // =========================================================================
  function toggleSample(swatchId) {
    const sw = getSwatch(swatchId);
    if (!sw) return;
    if (state.selectedSamples.has(swatchId)) {
      state.selectedSamples.delete(swatchId);
      showToast(`Đã bỏ mã ${sw.brand} ${sw.code} khỏi khay mẫu.`);
    } else {
      state.selectedSamples.add(swatchId);
      showToast(`Đã thêm ${sw.brand} ${sw.collectionName} ${sw.code} vào khay mẫu!`);
    }
    renderTray();
    renderCatalog();
  }

  function renderTray() {
    const count = state.selectedSamples.size;
    $("#sampleCount").textContent = count;
    $("#trayCountInline").textContent = count;
    const tray = $("#selectedSwatchesTray");

    if (count === 0) {
      tray.innerHTML = `<span class="tray-empty">Chưa chọn mã nào — nhấn “+ Mẫu” trên các thẻ màu phía trên để đính kèm vào yêu cầu.</span>`;
      return;
    }

    tray.innerHTML = Array.from(state.selectedSamples)
      .map((id) => {
        const sw = getSwatch(id);
        if (!sw) return "";
        return `
        <span class="tray-chip">
          <img src="${sw.image}" alt="${sw.code}" />
          <span>${sw.brand} ${sw.code}</span>
          <button type="button" data-remove-tray="${sw.id}" aria-label="Xóa ${sw.code}">×</button>
        </span>`;
      })
      .join("");
  }

  function buildRequestSummary() {
    const samples = Array.from(state.selectedSamples)
      .map((id) => {
        const s = getSwatch(id);
        return s ? `${s.brand} ${s.collectionName} ${s.code} (${s.viName})` : "";
      })
      .filter(Boolean);

    return [
      "=== YÊU CẦU MẪU & BÁO GIÁ SÀN VINYL MARTFLOOR ===",
      `Khách hàng / Đơn vị: ${$("#reqName").value || "(Chưa nhập)"}`,
      `Điện thoại / Zalo: ${$("#reqPhone").value || "(Chưa nhập)"}`,
      `Loại công trình: ${$("#reqProjectType").value}`,
      `Diện tích dự kiến: ${$("#reqArea").value || "(Chưa nhập)"}`,
      `Mã màu yêu cầu gửi mẫu (${samples.length}): ${samples.length ? samples.join(", ") : "Tư vấn đề xuất"}`,
      `Ghi chú: ${$("#reqNote").value || "Không có"}`
    ].join("\n");
  }

  function initSampleForm() {
    renderTray();

    $("#selectedSwatchesTray").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-remove-tray]");
      if (!btn) return;
      toggleSample(btn.dataset.removeTray);
    });

    $("#clearTrayBtn").addEventListener("click", () => {
      state.selectedSamples.clear();
      renderTray();
      renderCatalog();
      showToast("Đã làm trống khay mẫu.");
    });

    $("#sampleRequestForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const summary = buildRequestSummary();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(summary).catch(() => {});
      }
      showToast("Đã sao chép yêu cầu & mở Zalo MartFloor (0967 878 796) — dán để gửi ngay!");
      window.open("https://zalo.me/0967878796", "_blank", "noopener");
    });

    $("#copyBriefBtn").addEventListener("click", () => {
      const summary = buildRequestSummary();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(summary).then(() => {
          showToast("Đã sao chép nội dung tóm tắt — dán ngay vào Zalo!");
        });
      } else {
        showToast("Đã chuẩn bị tóm tắt yêu cầu của bạn.");
      }
    });
  }

  // =========================================================================
  // 9. Modals Keyboard & Scroll Reveal Observer
  // =========================================================================
  function initModalsAndReveal() {
    $("#closeSwatchModal").addEventListener("click", closeModals);
    $("#closeProjectModal").addEventListener("click", closeModals);

    ["#swatchModal", "#projectModal"].forEach((id) => {
      $(id).addEventListener("click", (e) => {
        if (e.target === $(id)) closeModals();
      });
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeModals();
      if ($("#projectModal").classList.contains("open")) {
        if (e.key === "ArrowLeft") openProjectLightbox(state.activeLightboxIndex - 1);
        if (e.key === "ArrowRight") openProjectLightbox(state.activeLightboxIndex + 1);
      }
    });

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in-view");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );

    $$(".reveal").forEach((el) => io.observe(el));
  }

  // Boot all modules
  document.addEventListener("DOMContentLoaded", () => {
    initNavigation();
    initHero();
    initCatalog();
    initProjects();
    initComparison();
    initEstimator();
    initSampleForm();
    initModalsAndReveal();
  });
})();
