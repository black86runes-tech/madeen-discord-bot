import { Client, GatewayIntentBits, Partials, EmbedBuilder, PermissionsBitField } from "discord.js";
import cron from "node-cron";

const TOKEN = process.env.BOT_TOKEN;

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessageReactions
  ],
  partials: [Partials.Message, Partials.Reaction, Partials.User]
});

let events = {};

const JOIN = "🫡";
const MAYBE = "❔";
const DECLINE = "⛔";

client.once("ready", () => {
  console.log(`Logged in as ${client.user.tag}`);
});

client.on("messageCreate", async message => {
  if (!message.content.startsWith("##Madeen create")) return;
  if (!message.member.permissions.has(PermissionsBitField.Flags.ManageGuild)) return;

  const args = message.content.split("|");
  if (args.length < 3)
    return message.reply("Format:\n##Madeen create | Event Title | YYYY-MM-DD HH:MM");

  const title = args[1].trim();
  const dateText = args[2].trim();
  const eventDate = new Date(dateText);

  if (isNaN(eventDate)) return message.reply("Invalid date format.");

  const embed = new EmbedBuilder()
    .setTitle(`📅 ${title}`)
    .setDescription("React below to RSVP:\n\n🫡 Join\n❔ Maybe\n⛔ Not Attending")
    .addFields(
      { name: "🫡 Attending", value: "None", inline: true },
      { name: "❔ Maybe", value: "None", inline: true },
      { name: "⛔ Not Attending", value: "None", inline: true },
      { name: "Event Date", value: dateText }
    )
    .setColor(0x00aaff);

  const msg = await message.channel.send({ embeds: [embed] });

  await msg.react(JOIN);
  await msg.react(MAYBE);
  await msg.react(DECLINE);

  events[msg.id] = {
    title,
    date: eventDate,
    channelId: message.channel.id,
    messageId: msg.id,
    attendees: [],
    maybe: [],
    declined: [],
    rem4d: false,
    rem2d: false,
    rem5h: false,
    thanked: false
  };

  message.reply("Event Created!");
});

client.on("messageReactionAdd", async (reaction, user) => {
  if (user.bot) return;

  const event = events[reaction.message.id];
  if (!event) return;

  const id = user.id;

  event.attendees = event.attendees.filter(u => u !== id);
  event.maybe = event.maybe.filter(u => u !== id);
  event.declined = event.declined.filter(u => u !== id);

  if (reaction.emoji.name === JOIN) event.attendees.push(id);
  if (reaction.emoji.name === MAYBE) event.maybe.push(id);
  if (reaction.emoji.name === DECLINE) event.declined.push(id);

  updateEventBoard(reaction.message, event);
});

async function updateEventBoard(message, event) {
  const embed = EmbedBuilder.from(message.embeds[0]);
  const format = arr => (arr.length ? arr.map(u => `<@${u}>`).join("\n") : "None");

  embed.spliceFields(0, 3,
    { name: "🫡 Attending", value: format(event.attendees), inline: true },
    { name: "❔ Maybe", value: format(event.maybe), inline: true },
    { name: "⛔ Not Attending", value: format(event.declined), inline: true }
  );

  await message.edit({ embeds: [embed] });
}

cron.schedule("* * * * *", async () => {
  const now = new Date();

  for (let id in events) {
    const event = events[id];
    const diff = event.date - now;

    const fourDays = 1000 * 60 * 60 * 24 * 4;
    const twoDays = 1000 * 60 * 60 * 48;
    const fiveHours = 1000 * 60 * 60 * 5;
    const oneHour = 1000 * 60 * 60;

    const channel = await client.channels.fetch(event.channelId);

    if (diff < fourDays && !event.rem4d) {
      event.rem4d = true;
      channel.send(`Reminder: **${event.title}** in 4 days!`);
    }

    if (diff < twoDays && !event.rem2d) {
      event.rem2d = true;
      channel.send(`Reminder: **${event.title}** in 48 hours!`);
    }

    if (diff < fiveHours && !event.rem5h) {
      event.rem5h = true;
      channel.send(`Reminder: **${event.title}** in 5 hours!`);
    }

    if (diff < 0 && !event.thanked) {
      event.thanked = true;
      setTimeout(() => {
        channel.send(`Thank you to everyone who attended **${event.title}**! 🫡`);
      }, oneHour);
    }
  }
});

client.login(TOKEN);
