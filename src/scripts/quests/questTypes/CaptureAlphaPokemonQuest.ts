/// <reference path="../Quest.ts" />

class CaptureAlphaPokemonQuest extends Quest implements QuestInterface {

    constructor(amount: number, reward: number) {
        super(amount, reward);
        this.focus = App.game.statistics.totalAlphaPokemonCaptured;
    }

    public static canComplete(): boolean {
        return PokemonFactory.canEncounterAlphas();
    }

    public static generateData(): number[] {
        const amount = SeededRand.intBetween(1, 3);
        const reward = Math.ceil(amount * GameConstants.ALPHA_BASE_REWARD);
        return [amount, super.randomizeReward(reward)];
    }

    get defaultDescription(): string {
        return `Capture ${this.amount.toLocaleString('en-US')} Alpha Pokémon.`;
    }

    toJSON() {
        const json = super.toJSON();
        json.name = this.constructor.name;
        return json;
    }
}
