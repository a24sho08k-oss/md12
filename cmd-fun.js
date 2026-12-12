const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]

const JOKES = [
  'Teacher: Nee yen late-aa vandha?\nStudent: Sign board la "School ahead, go slow" nu irundhudhu sir 😅',
  'Doctor: Unga problem enna?\nPatient: Enakku maranthuruthu doctor.\nDoctor: Eppo irundhu?\nPatient: Edhu? 🤔',
  'Wife: Naan azhagaa irukkena?\nHusband: Naan answer sonnaa sandai, sollaati innum periya sandai 😬',
  'Friend 1: Un phone la enna problem?\nFriend 2: Battery. Morning 100%, noon 20%, night 1% — namma mood maadhiri 🔋',
  'Student: Sir, exam la nalla mark vaanga enna pannanum?\nTeacher: Padikkanum.\nStudent: Vera option illaya? 😭'
]

const QUOTES = [
  'Muyarchi thiruvinaiyakkum, muyatrin inmai idumbai tharum. — Thirukkural',
  'Vizhuvadhu thappu illa, vizhundhu kidappadhu thaan thappu.',
  'Nee ninaikkura alavukku periya aal nee. Nambikkai vei!',
  'Oru naal, oru naal-nu wait pannaadha. Innaiku start pannu.',
  'Kalvi kan podhiyum, anubavam kai pidikkum.'
]

const EIGHT_BALL = ['Kandippaa 👍', 'Illa 👎', 'Irukkalaam 🤷', 'Konjam wait pannu ⏳', 'Sure ah! 🔥', 'Adhukku chance illa 😅', 'Naan sollamaatten 🤐']

export default [
  {
    name: 'joke',
    alias: ['comedy'],
    category: 'fun',
    desc: 'Tamil joke',
    run: ({ reply }) => reply('😂 ' + pick(JOKES))
  },
  {
    name: 'quote',
    alias: ['motivate'],
    category: 'fun',
    desc: 'Motivation quote',
    run: ({ reply }) => reply('💡 ' + pick(QUOTES))
  },
  {
    name: 'dice',
    alias: ['roll'],
    category: 'fun',
    desc: 'Dice roll',
    run: ({ reply }) => reply(`🎲 Vizhundhadhu: *${1 + Math.floor(Math.random() * 6)}*`)
  },
  {
    name: 'flip',
    alias: ['coin'],
    category: 'fun',
    desc: 'Toss a coin',
    run: ({ reply }) => reply(`🪙 *${Math.random() < 0.5 ? 'Head' : 'Tail'}*`)
  },
  {
    name: '8ball',
    category: 'fun',
    desc: 'Question ku bathil',
    usage: '<question>',
    run: ({ reply, text, prefix }) => (text ? reply('🎱 ' + pick(EIGHT_BALL)) : reply(`Question kelunga: *${prefix}8ball naalaikku mazhai varuma?*`))
  },
  {
    name: 'calc',
    alias: ['calculate'],
    category: 'fun',
    desc: 'Simple calculator',
    usage: '<2+2*5>',
    run({ reply, text }) {
      const expr = text.replace(/x/gi, '*').replace(/,/g, '')
      if (!/^[0-9+\-*/().%\s^]+$/.test(expr) || !expr.trim()) return reply('Numbers and + - * / ( ) mattum podunga. Example: 12*(3+4)')
      try {
        // characters are whitelisted above, so this can only evaluate arithmetic
        const out = Function(`"use strict"; return (${expr.replace(/\^/g, '**')})`)()
        if (typeof out !== 'number' || !isFinite(out)) throw new Error('bad')
        return reply(`🧮 ${text} = *${Math.round(out * 1e8) / 1e8}*`)
      } catch {
        return reply('❌ Expression puriyala.')
      }
    }
  }
]
