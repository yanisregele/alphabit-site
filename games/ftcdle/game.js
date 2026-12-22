(() => {
  'use strict'
  const $ = id => document.getElementById(id)
  const icon = name => '<svg aria-hidden="true"><use href="#' + name + '"/></svg>'
  const limit = 6
  const byId = new Map(teams.map(team => [team.number, team]))
  const normalize = value => value.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '')
  const index = teams.map(team => ({ team, name: normalize(team.name), number: String(team.number) }))
  const input = $('query')
  const options = $('options')
  const narrow = window.matchMedia('(max-width: 720px)')
  function setPlaceholder() {
    input.placeholder = narrow.matches ? 'Nume sau număr...' : 'Caută o echipă după nume sau număr...'
  }
  narrow.addEventListener('change',setPlaceholder)
  setPlaceholder()
  const storageKey = 'ftcdle:2026:v1'
  const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bucharest' })
  const dayNumber = ms => Math.floor(Date.parse(dateFormat.format(ms)) / 86400000)

  let saved = { days: {}, practice: null }
  let canSave = true
  function load() {
    try {
      const data = JSON.parse(localStorage.getItem(storageKey))
      if (data?.days) saved = data
    } catch { canSave = false }
  }
  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify(saved)) }
    catch { canSave = false }
  }
  load()

  // A fixed shuffle gives everyone the same daily order without repeating a team in a cycle.
  const schedule = teams.map(t => t.number).sort((a,b) => a-b)
  let seed = 20261217
  for (let i = schedule.length - 1; i > 0; i--) {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0
    const j = Math.floor(seed / 4294967296 * (i+1))
    ;[schedule[i],schedule[j]] = [schedule[j],schedule[i]]
  }
  let today = dayNumber(Date.now())
  let practice = false
  let round, target
  let matches = []
  let selected = -1
  const won = game => game.guesses.includes(game.answer)
  const finished = game => won(game) || game.guesses.length >= limit
  function freshPractice() {
    const pool = teams.filter(t => t.number !== saved.practice?.answer && t.number !== schedule[today % schedule.length])
    saved.practice = { answer: pool[Math.floor(Math.random() * pool.length)].number, guesses: [] }
    save()
  }
  function selectRound() {
    if (practice && !saved.practice) freshPractice()
    if (!practice && !saved.days[today]) saved.days[today] = { answer: schedule[today % schedule.length], guesses: [] }
    round = practice ? saved.practice : saved.days[today]
    target = byId.get(round.answer)
    input.value = ''
    closeMenu()
    $('modeBtn').setAttribute('aria-pressed',String(practice))
    $('dailyBtn').setAttribute('aria-pressed',String(!practice))
    $('round').textContent = practice ? 'Antrenament' : 'Echipa zilei'
    document.querySelector('.timer').hidden = practice
    draw()
  }

  function cell(value, expected) {
    const node = document.createElement('div')
    node.setAttribute('role','cell')
    node.className = 'cell'
    if (value === undefined) return node
    const exact = value === expected
    const numeric = typeof value === 'number'
    const direction = exact ? 'check' : numeric ? value < expected ? 'up' : 'down' : 'x'
    const meaning = {check:'corect', x:'greșit', up:'caută mai mare', down:'caută mai mic'}[direction]
    node.classList.add(exact ? 'yes' : numeric ? 'hint' : 'no')
    node.setAttribute('aria-label', value + ', ' + meaning)
    const label = document.createElement('span')
    label.textContent = value
    node.append(label)
    node.insertAdjacentHTML('beforeend',icon(direction))
    return node
  }
  function draw(animate = false) {
    const count = round.guesses.length
    const done = finished(round)
    $('count').textContent = count + '/' + limit
    $('segments').innerHTML = '<span class="filled"></span>'.repeat(count) + '<span></span>'.repeat(limit-count)
    $('grid').replaceChildren()
    for (let i = 0; i < limit; i++) {
      const guess = byId.get(round.guesses[i])
      const row = document.createElement('div')
      row.className = 'row'
      row.setAttribute('role','row')
      if (i === count && !done) row.classList.add('active')
      if (animate && i === count-1) row.classList.add('reveal')
      for (const key of ['name','number','year','region']) row.append(cell(guess?.[key], target[key]))
      $('grid').append(row)
    }
    $('form').hidden = done
    $('finish').hidden = !done
    $('newGame').hidden = !practice || done
    if (done) {
      $('finish').classList.toggle('won',won(round))
      $('outcome').textContent = won(round) ? 'Ai ghicit!' : 'Echipa era…'
      $('reveal').textContent = target.name + ' #' + target.number + ' · ' + target.year + ' · ' + target.region
      $('again').textContent = practice ? 'Altă rundă' : 'Copiază scorul'
    }
    if (animate) {
      const hints = [...$('grid').querySelectorAll('.reveal .cell')].map(c => c.getAttribute('aria-label'))
      $('live').textContent = done ? $('outcome').textContent + ' ' + $('reveal').textContent : hints.join('. ')
    }
  }

  function closeMenu() {
    $('menu').hidden = true
    input.setAttribute('aria-expanded','false')
    input.removeAttribute('aria-activedescendant')
    selected = -1
  }
  function highlight(i, scroll = false) {
    if (!matches.length) return
    if (selected >= 0) options.children[selected].setAttribute('aria-selected','false')
    selected = (i + matches.length) % matches.length
    const option = options.children[selected]
    option.setAttribute('aria-selected','true')
    input.setAttribute('aria-activedescendant',option.id)
    if (scroll) option.scrollIntoView({block:'nearest'})
  }
  function search() {
    const q = normalize(input.value)
    const rank = ({name, number}) => (number === q || name === q) ? 0 :
      (name.startsWith(q) || number.startsWith(q)) ? 1 : 2
    const hits = index.filter(x => x.name.includes(q) || x.number.includes(q))
    const duplicate = hits.some(x => rank(x) === 0 && round.guesses.includes(x.team.number))
    matches = duplicate ? [] : hits.filter(x => !round.guesses.includes(x.team.number)).sort((a,b) => rank(a)-rank(b))
    const fragment = document.createDocumentFragment()
    matches.forEach(({team}, i) => {
      const item = document.createElement('div')
      item.id = 'team-' + i
      item.setAttribute('role','option')
      item.setAttribute('aria-selected','false')
      item.textContent = team.name
      const tag = document.createElement('span')
      tag.textContent = '#' + team.number
      item.append(tag)
      item.insertAdjacentHTML('beforeend',icon('enter'))
      item.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') highlight(i) })
      item.addEventListener('click', () => guess(team))
      fragment.append(item)
    })
    options.replaceChildren(fragment)
    options.scrollTop = 0
    $('message').textContent = matches.length ? '' : hits.length ? 'Ai încercat deja această echipă.' : 'Nicio echipă găsită. Încearcă alt nume sau număr.'
    $('menu').hidden = false
    input.setAttribute('aria-expanded','true')
    input.removeAttribute('aria-activedescendant')
    selected = -1
    if (q) highlight(0)
  }
  function guess(team) {
    if (finished(round) || round.guesses.includes(team.number)) return
    if (dayNumber(Date.now()) !== today && !practice) { tick(); return }
    round.guesses.push(team.number)
    save()
    input.value = ''
    closeMenu()
    draw(true)
    if (finished(round)) $('again').focus({preventScroll:true})
    else if (window.matchMedia('(pointer: coarse)').matches) input.blur()
    else input.focus({preventScroll:true})
  }
  input.addEventListener('input',search)
  input.addEventListener('click', () => { if ($('menu').hidden) search() })
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeMenu()
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if ($('menu').hidden) search()
      const delta = e.key === 'ArrowDown' ? 1 : -1
      highlight(selected === -1 ? delta === 1 ? 0 : -1 : selected + delta,true)
    }
  })
  $('form').addEventListener('submit', e => {
    e.preventDefault()
    if ($('menu').hidden) search()
    if (selected >= 0) guess(matches[selected].team)
    else input.focus()
  })
  document.addEventListener('pointerdown', e => { if (!$('form').contains(e.target)) closeMenu() })
  $('form').addEventListener('focusout', e => {
    if (e.relatedTarget && !$('form').contains(e.relatedTarget)) closeMenu()
  })
  $('dailyBtn').onclick = () => { if (practice) { practice = false; selectRound() } }
  $('modeBtn').onclick = () => { if (!practice) { practice = true; selectRound() } }
  $('newGame').onclick = () => { freshPractice(); selectRound() }
  function resultText() {
    const date = new Date(today * 86400000).toLocaleDateString('ro-RO',{timeZone:'UTC'})
    const score = won(round) ? round.guesses.length : 'X'
    const lines = round.guesses.map(id => {
      const t = byId.get(id)
      return [t.number === target.number ? '🟩' : '🟥',
        t.number === target.number ? '🟩' : '🟨',
        t.year === target.year ? '🟩' : '🟨',
        t.region === target.region ? '🟩' : '🟥'].join('')
    })
    return ['FTCdle • ' + date + ' • ' + score + '/' + limit, ...lines].join('\n')
  }
  $('again').onclick = async () => {
    if (!practice) {
      const text = resultText()
      try {
        await navigator.clipboard.writeText(text)
        if (practice) return
        $('again').textContent = 'Scor copiat!'
        setTimeout(() => { if (!practice) $('again').textContent = 'Copiază scorul' }, 2000)
      } catch {
        $('resultText').value = text
        $('copy').showModal()
        $('resultText').select()
      }
      return
    }
    freshPractice()
    selectRound()
    input.focus({preventScroll:true})
  }

  function stats() {
    const games = Object.values(saved.days).filter(finished)
    const victories = games.filter(won)
    const counts = Array(limit).fill(0)
    for (const win of victories) counts[win.guesses.length-1]++
    let streak = 0
    let day = finished(saved.days[today] || { guesses: [] }) ? today : today-1
    while (saved.days[day] && won(saved.days[day])) { streak++; day-- }
    const items = {
      'Jucate': games.length, 'Victorii': victories.length,
      'Succes': Math.round(100*victories.length / (games.length || 1)) + '%', 'Serie': streak
    }
    $('summary').innerHTML = Object.entries(items).map(([label,n]) => '<div><strong>'+n+'</strong>'+label+'</div>').join('')
    const max = Math.max(...counts,1)
    $('distribution').innerHTML = counts.map((n,i) =>
      '<div class="bar">'+(i+1)+'<span style="--share:'+n/max*100+'%"></span><b>'+n+'</b></div>'
    ).join('')
    if (!canSave) $('saveInfo').textContent = 'Stocarea locală e blocată. Rezultatele se păstrează doar până reîncarci pagina.'
  }
  $('teamCount').textContent = teams.length
  $('rulesBtn').onclick = () => $('rules').showModal()
  $('statsBtn').onclick = () => { stats(); $('statistics').showModal() }
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.querySelector('.close').onclick = () => dialog.close()
    dialog.onclick = e => {
      const b = dialog.getBoundingClientRect()
      if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) dialog.close()
    }
  }

  // Find the next midnight in Romania, including days when the UTC offset changes.
  function nextMidnight() {
    let lo = Date.now(), hi = lo + 26*3600000
    while (hi-lo > 1) {
      const mid = Math.floor((lo+hi)/2)
      if (dayNumber(mid) === today) lo = mid
      else hi = mid
    }
    return hi
  }
  let reset = nextMidnight()
  function tick() {
    const now = Date.now()
    if (dayNumber(now) !== today) {
      today = dayNumber(now)
      reset = nextMidnight()
      if (!practice) selectRound()
      if ($('statistics').open) stats()
    }
    const s = Math.max(0, Math.ceil((reset-now)/1000))
    $('time').textContent = [Math.floor(s/3600), Math.floor(s/60)%60, s%60].map(n => String(n).padStart(2,'0')).join(':')
  }
  window.addEventListener('storage', e => {
    if (e.key === storageKey && e.newValue) {
      load()
      selectRound()
      if ($('statistics').open) stats()
    }
  })
  selectRound()
  tick()
  setInterval(tick,1000)
  document.addEventListener('visibilitychange',tick)
})()
