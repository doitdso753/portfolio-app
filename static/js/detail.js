'use strict';

(function () {
  const common = window.PortfolioCommon;

  document.querySelectorAll('.detail-page__back').forEach((link) => {
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!('BroadcastChannel' in window)) return;

      event.preventDefault();
      const channel = new BroadcastChannel('portfolio-home');
      const requestId = `${Date.now()}-${Math.random()}`;
      const goToList = () => {
        channel.close();
        window.location.assign(link.href);
      };
      const timeout = window.setTimeout(goToList, 500);

      channel.addEventListener('message', (message) => {
        if (message.data?.type !== 'home-open' || message.data.requestId !== requestId) return;
        window.clearTimeout(timeout);
        channel.close();
        window.close();
        // Directly opened tabs may not be closable by script.
        window.setTimeout(() => window.location.assign(link.href), 150);
      });
      channel.postMessage({ type: 'find-home', requestId });
    });
  });
  const detailItems = document.querySelectorAll('[data-detail-item]');
  const sectionLinks = Array.from(document.querySelectorAll('.detail-page .navbar a[href^="#"]'));
  const sections = sectionLinks.map((link) => document.querySelector(link.getAttribute('href')));
  const navToggle = document.querySelector('.detail-page .navbar__toggle');
  const navList = document.querySelector('.detail-page .navbar__list');

  if (navToggle != null && navList != null) {
    const setNavOpen = (isOpen) => {
      navList.classList.toggle('open', isOpen);
      navToggle.setAttribute('aria-expanded', String(isOpen));
      navToggle.setAttribute('aria-label', isOpen ? '목차 닫기' : '목차 열기');
    };

    navToggle.addEventListener('click', () => {
      setNavOpen(navToggle.getAttribute('aria-expanded') !== 'true');
    });

    sectionLinks.forEach((link) => {
      link.addEventListener('click', () => {
        if (window.matchMedia('(max-width: 768px)').matches) setNavOpen(false);
      });
    });
  }

  if (sectionLinks.length > 0 && sections.every(Boolean)) {
    const updateCurrentSection = () => {
      let currentIndex = -1;
      sections.forEach((section, index) => {
        if (section.getBoundingClientRect().top <= 120) currentIndex = index;
      });
      sectionLinks.forEach((link, index) => {
        if (index === currentIndex) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    };
    let scheduled = false;
    const scheduleUpdate = () => {
      if (scheduled) return;
      scheduled = true;
      window.requestAnimationFrame(() => {
        updateCurrentSection();
        scheduled = false;
      });
    };
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener('load', scheduleUpdate);
    updateCurrentSection();
  }

  document.body.classList.add('detail-ready');

  if (common != null) {
    common.initArrowUp({
      targetSelector: '#detail-panel',
      triggerOffset: 240,
    });
  }

  if (!('IntersectionObserver' in window) || detailItems.length === 0) {
    detailItems.forEach((item) => item.classList.add('visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          observer.unobserve(entry.target);
        }
      });
    },
    {
      threshold: 0.18,
    }
  );

  detailItems.forEach((item) => {
    observer.observe(item);
  });
})();

// 개선 전후 배지와 다이어그램 제목 스타일 적용
function styleDiagramHeadings(diagram) {
  // 그룹 제목에서 개선 전후 배지 문구와 제목 본문 분리
  diagram.querySelectorAll('.cluster-label text').forEach((text) => {
    const match = text.textContent.trim().match(/^(개선 [전후])\s+(.+)$/);
    if (!match) return;
    const [, label, title] = match;
    const bounds = text.getBBox();
    const badge = document.createElementNS(text.namespaceURI, 'tspan');
    badge.textContent = label;
    badge.style.fontSize = '12px';
    const heading = document.createElementNS(text.namespaceURI, 'tspan');
    heading.textContent = title;
    heading.setAttribute('dx', '15');
    text.replaceChildren(badge, heading);
    text.style.fontWeight = '700';
    text.style.textAnchor = 'start';
    // 배지와 제목을 합친 너비 기준으로 가로 중앙 정렬
    text.setAttribute('x', bounds.x + (bounds.width - text.getComputedTextLength()) / 2 + 3);
    text.setAttribute('y', bounds.y + 15);
    // 배지 문구의 실제 크기에 맞춰 개선 전후 배경색과 여백 적용
    const box = badge.getBBox();
    const background = document.createElementNS(text.namespaceURI, 'rect');
    background.setAttribute('x', box.x - 6);
    background.setAttribute('y', box.y - 3);
    background.setAttribute('width', box.width + 12);
    background.setAttribute('height', box.height + 6);
    background.setAttribute('rx', 4);
    background.style.fill = label === '개선 후' ? '#ffe3e0' : '#eff0f2';
    background.style.stroke = 'none';
    text.before(background);
  });
}

// 개선 전 검색 박스 간격 축소 및 다이어그램 높이 조정
function compactSearchBoxes(diagram, direction) {
  // 개선 전 검색 박스의 화면 좌표 측정 및 상단 위치순 정렬
  const boxes = Array.from(diagram.querySelectorAll('.node.compactSearch'));
  if (!boxes.length) return;
  const svg = diagram.querySelector('svg');
  const scale = svg.getScreenCTM()?.d;
  if (!scale) return;
  const bounds = boxes.map(node => {
    const { top, bottom } = node.getBoundingClientRect();
    return { node, top, bottom };
  }).sort((a, b) => a.top - b.top);
  const panel = boxes[0].closest('.nodes')?.parentElement;
  const frame = panel?.querySelector('.cluster > rect');
  const after = Array.from(svg.querySelectorAll('.cluster > rect')).find(rect => rect !== frame);
  if (!frame || !after) return;
  const extraHeight = (frame.getBoundingClientRect().bottom - after.getBoundingClientRect().bottom) / scale;

  // 박스 간격을 SVG 좌표로 환산한 뒤 목표 간격을 초과한 만큼 이동량 누적
  let saved = 0;
  for (let i = 1; i < bounds.length; i++) {
    saved += Math.max(0, (bounds[i].top - bounds[i - 1].bottom) / scale - 25);
    const shift = svg.createSVGTransform();
    shift.setTranslate(0, -saved);
    bounds[i].node.transform.baseVal.insertItemBefore(shift, 0);
  }
  frame.height.baseVal.value -= saved;
  if (direction === 'TB') {
    // 세로 배치에서는 줄어든 높이만큼 개선 후 영역을 위로 이동
    const group = after.closest('.nodes > g');
    if (!group) return;
    const shift = svg.createSVGTransform();
    shift.setTranslate(0, -saved);
    group.transform.baseVal.insertItemBefore(shift, 0);
    svg.viewBox.baseVal.height -= saved;
  } else {
    // 가로 배치에서는 두 영역의 하단에 공통으로 남는 여백만 제거
    svg.viewBox.baseVal.height -= Math.min(saved, Math.max(0, extraHeight));
  }
}

// 가로로 배치된 개선 전후 영역의 상단 정렬
function alignDiagramTops(diagram) {
  // 개선 전후 그룹의 화면상 상단 좌표 수집
  const panels = Array.from(diagram.querySelectorAll('.cluster > rect'), rect => ({
    group: rect.closest('.nodes > g'),
    top: rect.getBoundingClientRect().top,
  }));
  if (panels.length !== 2 || panels.some(panel => !panel.group)) return;

  // 가장 높은 그룹을 기준으로 노드와 연결선을 함께 상단 정렬
  const top = Math.min(...panels.map(panel => panel.top));
  for (const panel of panels) {
    if (panel.top === top) continue;
    const scale = panel.group.parentElement.getScreenCTM()?.d;
    if (!scale) continue;
    const shift = diagram.querySelector('svg').createSVGTransform();
    shift.setTranslate(0, (top - panel.top) / scale);
    panel.group.transform.baseVal.insertItemBefore(shift, 0);
  }
}

// 개발 이슈 다이어그램의 반응형 렌더링 및 스타일 적용
async function renderIssueDiagrams() {
  const diagrams = document.querySelectorAll('.issue-diagram');
  if (!diagrams.length) return;

  const { default: mermaid } = await import('/vendor/mermaid/mermaid.esm.min.mjs');
  const styles = getComputedStyle(document.body);
  // 상세 페이지의 글꼴과 색상을 반영한 Mermaid 공통 스타일 설정
  mermaid.initialize({
    startOnLoad: false,
    theme: 'base',
    themeVariables: {
      fontFamily: styles.fontFamily,
      fontSize: '15px',
      primaryColor: '#fff5f4',
      primaryBorderColor: styles.getPropertyValue('--color-pink').trim(),
      primaryTextColor: styles.color,
      lineColor: styles.getPropertyValue('--color-light-grey').trim(),
    },
    flowchart: { htmlLabels: false, padding: 12, rankSpacing: 36, nodeSpacing: 18,
      subGraphTitleMargin: { top: 10, bottom: 12 } },
  });

  // 다이어그램 간 글자 크기 통일을 위한 SVG 표시 너비 조정
  function alignDiagramSizes() {
    const charts = Array.from(diagrams, diagram => diagram.querySelector(':scope > svg'))
      .filter(chart => chart?.viewBox.baseVal.width > 0);
    const widest = Math.max(...charts.map(chart => chart.viewBox.baseVal.width));
    for (const chart of charts) {
      chart.style.width = (chart.viewBox.baseVal.width / widest) * 100 + '%';
    }
  }

  for (const [index, diagram] of diagrams.entries()) {
    let direction;
    const observer = new ResizeObserver(async ([entry]) => {
      // 카드 너비에 따라 가로·세로 배치가 바뀔 때만 다시 렌더링
      const next = entry.contentRect.width < 480 ? 'TB' : 'LR';
      if (next === direction) return;
      direction = next;
      try {
        const source = `flowchart ${next}\n${diagram.dataset.flow}`;
        const { svg } = await mermaid.render('issue-flow-' + index, source);
        // 렌더링 중 배치 방향이 바뀐 경우 이전 결과 무시
        if (direction === next) {
          diagram.innerHTML = svg;
          styleDiagramHeadings(diagram);
          alignDiagramSizes();
          if (next === 'LR') alignDiagramTops(diagram);
          compactSearchBoxes(diagram, next);
        }
      } catch (error) {
        diagram.textContent = diagram.getAttribute('aria-label');
        console.error(error);
      }
    });
    observer.observe(diagram);
  }
}

renderIssueDiagrams().catch(console.error);
