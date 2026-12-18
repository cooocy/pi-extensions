import { annoyed } from "./assets/annoyed.ts";
import { confused } from "./assets/confused.ts";
import { dizzy } from "./assets/dizzy.ts";
import { excited } from "./assets/excited.ts";
import { faint } from "./assets/faint.ts";
import { happy } from "./assets/happy.ts";
import { poke } from "./assets/poke.ts";
import { recover } from "./assets/recover.ts";
import { wakeup } from "./assets/wakeup.ts";

export const interactions = { poke, happy, excited, confused, annoyed, dizzy, recover, faint, wakeup };
type Reaction = keyof typeof interactions;

export class Interaction {
	action?: Reaction;
	private clicks: number[] = [];
	private streak = 0;
	private started = 0;
	private period = 0;
	private until = 0;
	private index = 0;

	get frame() {
		return this.action && interactions[this.action][this.index];
	}

	reset() {
		this.action = undefined;
		this.clicks.length = 0;
		this.streak = 0;
	}

	private play(action: Reaction, now: number) {
		if (this.action !== action) {
			this.action = action;
			this.started = now;
			this.period = interactions[action].reduce((ms, frame) => ms + frame.duration, 0);
			this.index = 0;
		}
		this.until = now + (action === "dizzy" ? 3000 : this.period);
	}

	click(now: number, sleeping: boolean) {
		if (this.action === "faint") return;
		if (this.action === "dizzy" || this.action === "recover") {
			this.play(++this.streak >= 30 ? "faint" : "dizzy", now);
			return;
		}
		this.clicks = sleeping ? [] : this.clicks.filter((time) => now - time <= 3000);
		this.clicks.push(now);
		const count = this.clicks.length;
		if (count >= 13) {
			this.streak = count;
			this.play("dizzy", now);
		} else if (count >= 9) this.play("annoyed", now);
		else if (count >= 6) this.play("confused", now);
		else if (count >= 4 || (count === 3 && now - this.clicks[0] <= 1000)) this.play("excited", now);
		else if (count >= 2) this.play("happy", now);
		else this.play(sleeping ? "wakeup" : "poke", now);
	}

	expire(now: number) {
		if (!this.action) return false;
		if (now >= this.until && this.action === "dizzy") this.play("recover", this.until);
		if (now >= this.until) {
			if (this.action === "recover" || this.action === "faint") this.reset();
			else this.action = undefined;
			return true;
		}
		return false;
	}

	advance(now: number) {
		if (!this.action) return Infinity;
		const frames = interactions[this.action];
		let elapsed = (now - this.started) % this.period;
		this.index = 0;
		while (elapsed >= frames[this.index].duration) elapsed -= frames[this.index++].duration;
		return Math.min(this.until, now + frames[this.index].duration - elapsed);
	}
}
