import { useState } from 'react';
import { MAX_PLAYERS, SIDE_NAMES, TEAM_COLORS } from '../../game/engine.js';
import { ONLINE_MODES } from '../../game/modes.js';
import { QUICK_CHAT } from '../../game/quickchat.js';
import { WEAPONS } from '../../game/weapons/index.js';
import { MAX_NAME } from '../../net/protocol.js';
import { RandomPreview, WeaponPreview } from '../Previews.jsx';
import { Avatar, LevelBadge, RankedLine, RoleTags } from '../Profile.jsx';
import { Modal, ModalHead, Seg } from '../sleek.jsx';
import { ArenaPick, Demo, Group, LiveScreen, WeaponButtons } from './LiveScreen.jsx';

// The online menu: open lobbies over the preview; quick match, rooms and the code below.
export function LiveOnline({ name, setName, code, setCode, busy, error, go, onBack, lobbies }) {
  return (
    <LiveScreen
      className="lv-online" header={{ onBack, kicker: 'Multiplayer', title: 'Online' }}
      demo={<Demo weapons={['sword', 'hammer']} random={[true, true]} arena="dojo" randomArena />}
      view={<div className="lv-lobbies">{lobbies}</div>}
    >
      <Group area="p1" name="Your name">
        <label className="sl-field"><span className="sl-label">Your name</span>
          <input value={name} maxLength={MAX_NAME} placeholder="Player" onChange={(e) => setName(e.target.value)} />
        </label>
        <p className="sl-note lv-hint">With a friend? Create a room, pick Teams 2v2 and Find opponents.</p>
      </Group>
      <Group area="go" name="Quick match" className="go">
        {(error || busy) && <p className={`sl-note ${error ? 'warn' : ''}`} role="status">{error || 'Connecting…'}</p>}
        <button className="sl-ready" disabled={busy} onClick={() => go({ t: 'quick' })} title="Join an open public room; it starts once a second player is in"><span>Quick match</span></button>
      </Group>
      <Group area="p2" name="Rooms">
        <div className="lv-row">
          <button className="sl-btn" disabled={busy} onClick={() => go({ t: 'quick', teams: true })} title="Team up with other players; CPUs fill in if nobody else turns up">2v2 Quick match</button>
          <button className="sl-btn" disabled={busy} onClick={() => go({ t: 'create' })} title="Get a 4-letter code to send your friends">Create room</button>
        </div>
        <form className="lv-row lv-code" onSubmit={(e) => { e.preventDefault(); if (!busy && code.length === 4) go({ t: 'join', code }); }}>
          <input className="online-code" value={code} maxLength={4} placeholder="Room code" aria-label="Room code" autoCapitalize="characters" onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} />
          <button className="sl-btn primary" disabled={busy || code.length !== 4}>Join</button>
        </form>
      </Group>
    </LiveScreen>
  );
}

// The lobby. Online.jsx owns the state; invite, chat and rules arrive as ready-made panels.
export function LiveLobby({
  room, me, isHost, teams, watching, owned, myWeapon, onWeapon, send, setConfig, startsIn, ranked, error, bubbles, chat,
  onLeave, setPicking, setInfo, share, invitePanel, chatPanel, visibility, rulesPanel, PingTag, popups,
}) {
  const [panel, setPanel] = useState(null); // 'invite' | 'chat' | 'rules' | a CPU's slot index
  const { config } = room;
  const color = me?.color ?? '#2fb4ff';
  const mine = Object.keys(WEAPONS).filter((k) => !owned || owned.has(k));
  const humans = room.players.filter((p) => p.human).length;
  const cpu = typeof panel === 'number' ? room.players.find((p) => p.slot === panel && p.bot) : null;
  const free = MAX_PLAYERS - room.players.length;

  const status = error ? error
    : startsIn !== null ? `Starting in ${startsIn}…${teams && free ? ' (CPUs fill empty places)' : ''}`
      : room.queue ? 'Looking for opponents in 2v2 Quick match…'
        : watching ? 'You’re watching. You’ll get a place when one frees up.'
          : room.quick && humans < 2 ? 'Waiting for another player to join…'
            : isHost ? (room.players.length < 2 ? 'Need at least 2 fighters: add a CPU or wait for a friend' : 'Everyone ready?')
              : 'Waiting for the host to start…';

  const slot = (p) => {
    const Tag = p.bot && isHost ? 'button' : 'div';
    return (
      <Tag key={p.slot} className={`lv-slot ${p.slot === room.you ? 'me' : ''}`} style={{ '--team': p.color }} {...(Tag === 'button' ? { onClick: () => setPanel(p.slot), 'aria-label': `Set up ${p.name}` } : {})}>
        <span className="lv-slot-art">{p.random ? <RandomPreview /> : <WeaponPreview weaponKey={p.weapon} color={p.color} />}</span>
        <span className="lv-slot-name"><Avatar avatar={p.avatar} size={26} ring={p.color} /><b>{p.name}</b>{p.lv && <LevelBadge level={p.lv} size={20} />}</span>
        <span className="lv-slot-sub">{p.random ? 'Random' : WEAPONS[p.weapon]?.name}</span>
        <span className="lv-slot-tags"><RoleTags roles={p.roles} />{p.slot === room.you && <i>you</i>}{p.host && <i>host</i>}{p.bot && <i>{isHost ? 'CPU · edit' : 'CPU'}</i>}<PingTag ms={p.ping} /></span>
        {bubbles[p.slot] && <span key={bubbles[p.slot].key} className="lobby-chat-bubble">{QUICK_CHAT[bubbles[p.slot].i]}</span>}
      </Tag>
    );
  };
  const empty = (i) => (isHost && !room.queue
    ? <button key={`e${i}`} className="lv-slot empty" onClick={() => send({ t: 'bot', add: true, level: 2 })}><b>+</b><span>Add CPU</span></button>
    : <div key={`e${i}`} className="lv-slot empty"><b>?</b><span>Open</span></div>);

  const fresh = chat.length > 0 && Date.now() - chat[chat.length - 1].localAt < 5000;

  return (
    <LiveScreen
      className="lv-lobby" style={{ '--team': color }}
      header={{
        onBack: onLeave, backLabel: 'Leave', title: `Room ${room.code}`,
        kicker: room.quick ? 'Quick match' : room.official ? 'Official room' : room.public ? 'Public room' : room.friends ? 'Friends room' : 'Private room',
        right: !room.quick && <button className="sl-btn small" onClick={() => navigator.clipboard?.writeText(share)}>Copy invite link</button>,
      }}
      demo={<Demo weapons={room.players.length > 1 ? room.players.map((p) => p.weapon) : [myWeapon, 'sword']} random={room.players.map((p) => p.random)} arena={config.arena} randomArena={config.randomArena} gameMode={config.gameMode === 'gunGame' ? 'gunGame' : 'classic'} />}
      headerExtra={<ArenaPick arena={config.arena} random={config.randomArena} onPick={isHost ? (k) => setConfig({ arena: k }) : null} onRandom={() => setConfig({ randomArena: !config.randomArena })} />}
      view={(
        <>
          {teams ? (
            <div className="lv-slots teams">
              {[0, 1].map((t) => {
                const list = room.players.filter((p) => p.team === t);
                const canJoin = !watching && me && me.team !== t && (list.length < 2 || list.some((p) => p.bot));
                return (
                  <section key={t} className="lv-side" style={{ '--team': TEAM_COLORS[t][0] }}>
                    <header><b>{SIDE_NAMES[t]}</b>{canJoin && <button className="sl-btn small" onClick={() => send({ t: 'team', team: t })}>Join</button>}</header>
                    <div>{list.map(slot)}{Array.from({ length: Math.max(0, 2 - list.length) }, (_, i) => empty(`${t}${i}`))}</div>
                  </section>
                );
              })}
            </div>
          ) : <div className="lv-slots">{room.players.map(slot)}{Array.from({ length: free }, (_, i) => empty(i))}</div>}
        </>
      )}
      extra={(
        <>
          {cpu && (
            <Modal onClose={() => setPanel(null)} label={`${cpu.name} setup`}>
              <ModalHead kicker="CPU fighter" title={cpu.name} onClose={() => setPanel(null)} />
              <Seg label="CPU difficulty" value={cpu.level} onChange={(l) => send({ t: 'bot', slot: cpu.slot, level: l })} options={[[1, 'Easy'], [2, 'Normal'], [3, 'Hard']]} />
              <button className="sl-btn" onClick={() => { setPanel(null); setPicking(cpu.slot); }}>Weapon: {cpu.random ? 'Random each round' : WEAPONS[cpu.weapon]?.name}</button>
              {teams && <button className="sl-btn" onClick={() => send({ t: 'bot', slot: cpu.slot, team: 1 - cpu.team })}>Switch side</button>}
              <button className="sl-btn" onClick={() => { send({ t: 'bot', remove: cpu.slot }); setPanel(null); }}>Remove this CPU</button>
            </Modal>
          )}
          {panel === 'invite' && (
            <Modal onClose={() => setPanel(null)} label="Invite friends">
              <ModalHead kicker="Room code" title={room.code} onClose={() => setPanel(null)} />
              <button className="sl-btn primary" onClick={() => navigator.clipboard?.writeText(share)}>Copy invite link</button>
              {visibility}
              {room.watchers?.length > 0 && <p className="sl-note">Watching: {room.watchers.join(', ')}</p>}
              {invitePanel}
            </Modal>
          )}
          {panel === 'chat' && <Modal onClose={() => setPanel(null)} label="Quick chat"><ModalHead kicker="Say it fast" title="Quick chat" onClose={() => setPanel(null)} />{chatPanel}</Modal>}
          {panel === 'rules' && <Modal onClose={() => setPanel(null)} className="lv-rules" label="Match rules"><ModalHead kicker={isHost ? 'Match setup' : 'Set by the host'} title="Rules" onClose={() => setPanel(null)} />{rulesPanel}</Modal>}
          {popups}
        </>
      )}
    >
      <Group area="p1" name="Your weapon" color={color}>
        <WeaponButtons
          who="You" weapon={myWeapon} pool={mine} random={!!me?.random} disabled={watching} keys
          onPick={onWeapon} onOpen={() => setPicking('me')} onMoves={() => setInfo(myWeapon)}
          onRandom={() => send(me?.random ? { t: 'pick', weapon: me.weapon } : { t: 'pick', random: true })}
        />
        {ranked && <RankedLine ranked={ranked} />}
      </Group>
      <Group area="go" name="Start" className="go">
        <p className={`sl-note ${error ? 'warn' : ''} ${startsIn !== null ? 'soon' : ''}`} role="status">{status}</p>
        {isHost && !room.queue && <button className="sl-ready" disabled={room.players.length < 2} onClick={() => send({ t: 'start' })}><span>Start</span></button>}
      </Group>
      <Group area="p2" name="Room">
        <div className="lv-row">
          <button className="sl-btn" onClick={() => setPanel('invite')}>Invite</button>
          {chatPanel && <button className={`sl-btn toggle ${fresh ? 'on' : ''}`} onClick={() => setPanel('chat')}>Chat</button>}
          <button className="sl-btn" onClick={() => setPanel('rules')}>Rules</button>
          {teams && !room.quick && isHost && <button className="sl-btn primary" disabled={humans > 2 || !!room.queue} onClick={() => send({ t: 'queue' })} title="Your party plays as one side against another party. CPUs fill in if nobody comes.">Find opponents</button>}
        </div>
        <Seg label="Game mode" disabled={!isHost || room.quick} value={config.gameMode ?? 'classic'} onChange={(k) => setConfig({ gameMode: k })} options={Object.entries(ONLINE_MODES).map(([k, m]) => [k, m.name])} />
      </Group>
    </LiveScreen>
  );
}
