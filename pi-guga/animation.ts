import { coding } from "./assets/coding.ts";
import { error } from "./assets/error.ts";
import { reading } from "./assets/reading.ts";
import { running } from "./assets/running.ts";
import { searching } from "./assets/searching.ts";
import { sleeping } from "./assets/sleeping.ts";
import { success } from "./assets/success.ts";
import { thinking } from "./assets/thinking.ts";
import { waiting } from "./assets/waiting.ts";
import { idle } from "./assets/idle.ts";

export const animations = { idle, thinking, reading, coding, searching, running, waiting, success, error, sleeping };
export type Action = keyof typeof animations;

export class Player {
	action: Action = "idle";
	private index = 0;
	private readonly speed: number;
	nextFrame: number;

	constructor(speed: number, now: number) {
		this.speed = speed;
		this.nextFrame = now + this.duration();
	}

	get frame() {
		return animations[this.action][this.index];
	}

	private duration() {
		return Math.max(16, this.frame.duration / this.speed);
	}

	play(action: Action, now: number) {
		if (this.action === action) return;
		this.action = action;
		this.index = 0;
		this.nextFrame = now + this.duration();
	}

	advance(now: number) {
		if (now < this.nextFrame) return false;
		this.index = (this.index + 1) % animations[this.action].length;
		this.nextFrame = now + this.duration();
		return this.index === 0;
	}
}
