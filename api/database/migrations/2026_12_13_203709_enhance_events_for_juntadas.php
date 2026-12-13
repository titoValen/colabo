<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('events', function (Blueprint $table) {
            $table->string('status')->default('organizing')->after('description');
            $table->string('location_name')->nullable()->after('starts_at');
            $table->string('location_address')->nullable()->after('location_name');
            $table->decimal('position_x', 10, 2)->nullable()->after('location_address');
            $table->decimal('position_y', 10, 2)->nullable()->after('position_x');
            $table->dateTime('starts_at')->nullable()->change();
        });

        Schema::create('event_attendances', function (Blueprint $table) {
            $table->foreignId('event_id')->constrained('events')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('status')->default('pending');
            $table->primary(['event_id', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('event_attendances');
        Schema::table('events', function (Blueprint $table) {
            $table->dropColumn(['status', 'location_name', 'location_address', 'position_x', 'position_y']);
        });
    }
};
