import Requirement from '../requirements/Requirement';
import Setting from './Setting';

export default class OrderSetting<T> extends Setting<T[]> {
    constructor(
        name: string,
        displayName: string,
        defaultValue: T[],
        requirement: Requirement = undefined,
        saveAsDefault: boolean = true,
        private readonly insertMissingBefore?: ReadonlyMap<T, T>,
    ) {
        super(
            name,
            displayName,
            [],
            defaultValue,
            requirement,
            saveAsDefault,
        );
    }

    validValue(value: T[]): boolean {
        const order = this.withMissingValues(value);
        const all = new Set(order);
        return order.length === this.defaultValue.length && this.defaultValue.every(v => all.has(v));
    }

    set(value: T[]): void {
        super.set(this.withMissingValues(value));
    }

    private withMissingValues(value: T[]): T[] {
        if (!Array.isArray(value) || !this.insertMissingBefore || value.length >= this.defaultValue.length) {
            return value;
        }
        const order = [...value];
        this.insertMissingBefore.forEach((before, item) => {
            const index = order.indexOf(before);
            if (index >= 0 && !order.includes(item)) {
                order.splice(index, 0, item);
            }
        });
        return order;
    }
}
