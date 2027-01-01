import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import EggType from './EggType';
import { EggItemType } from '../GameConstants';

// The legacy Breeding script is bundled as a global, not exported as a module.
// Exercise the real class in isolation without initializing the entire game.
const source = readFileSync('src/scripts/breeding/Breeding.ts', 'utf8');
const script = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2019, module: ts.ModuleKind.None },
}).outputText;
const Breeding = runInNewContext(`${script}\nBreeding;`, {
    EggType,
    console: { error: vi.fn() },
    Notifier: { notify: vi.fn() },
    NotificationConstants: {
        NotificationOption: { success: 'success' },
        NotificationSound: { Hatchery: { empty_queue: 'empty_queue' } },
        NotificationSetting: { Hatchery: { empty_queue: 'empty_queue' } },
    },
});

function createHatchery(queue: Array<[EggType, number]>, slots = 3) {
    const existingEggs = Array.from({ length: slots }, () => ({ isNone: () => false }));
    const eggs = [...existingEggs, ...Array.from({ length: 4 - slots }, () => ({ isNone: () => true }))];
    const queuedEgg = { isNone: () => false };
    const breeding = Object.assign(Object.create(Breeding.prototype), {
        _eggList: eggs.map(egg => ko.observable(egg)),
        _eggSlots: ko.observable(slots),
        _queueList: ko.observableArray(queue),
        hatcheryHelpers: { hired: () => [false, false, false, false] },
        createItemEgg: vi.fn(() => queuedEgg),
        createEgg: vi.fn(() => queuedEgg),
    });
    return { breeding, queuedEgg, existingEggs };
}

describe('Unlocking a Hatchery slot', () => {
    it('immediately fills the new slot from the front of the queue', () => {
        const { breeding, queuedEgg, existingEggs } = createHatchery([
            [EggType.EggItem, EggItemType.Grass_egg],
            [EggType.Pokemon, 1],
        ]);

        breeding.gainEggSlot();

        expect(breeding.eggSlots).toBe(4);
        expect(breeding.eggList.slice(0, 3).map(egg => egg())).toEqual(existingEggs);
        expect(breeding.eggList[3]()).toBe(queuedEgg);
        expect(breeding.createItemEgg).toHaveBeenCalledOnce();
        expect(breeding.createItemEgg).toHaveBeenCalledWith(EggItemType.Grass_egg);
        expect(breeding.createEgg).not.toHaveBeenCalled();
        expect(breeding.queueList()).toEqual([[EggType.Pokemon, 1]]);
    });

    it('leaves the new slot empty when the queue is empty', () => {
        const { breeding } = createHatchery([]);

        breeding.gainEggSlot();

        expect(breeding.eggSlots).toBe(4);
        expect(breeding.eggList[3]().isNone()).toBe(true);
    });

    it('preserves the queue if every slot is already unlocked', () => {
        const { breeding } = createHatchery([[EggType.Pokemon, 1]], 4);

        breeding.gainEggSlot();

        expect(breeding.eggSlots).toBe(4);
        expect(breeding.queueList()).toEqual([[EggType.Pokemon, 1]]);
    });
});
