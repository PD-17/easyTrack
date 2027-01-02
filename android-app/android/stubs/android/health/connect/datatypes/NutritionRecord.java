package android.health.connect.datatypes;

import android.health.connect.datatypes.units.Energy;
import android.health.connect.datatypes.units.Mass;
import java.time.Instant;

public final class NutritionRecord extends IntervalRecord {
    public static final class Builder {
        public Builder(Metadata about, Instant from, Instant to) { }
        public NutritionRecord build() { return null; }
        public Builder setMealName(String name) { return null; }
        public Builder setMealType(int meal) { return null; }
        public Builder setEnergy(Energy n) { return null; }
        public Builder setProtein(Mass n) { return null; }
        public Builder setTotalCarbohydrate(Mass n) { return null; }
        public Builder setTotalFat(Mass n) { return null; }
        public Builder setDietaryFiber(Mass n) { return null; }
        public Builder setSugar(Mass n) { return null; }
    }
}
