<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('polls', function (Blueprint $table) {
            $table->id();
            $table->foreignId('group_id')->constrained('groups', 'id')->cascadeOnDelete();
            $table->foreignId('creator_id')->constrained('users', 'id');
            $table->string('title');
            $table->text('description')->nullable();
            $table->dateTime('closes_at')->nullable();
            $table->boolean('multiple_choices')->default(false);
            $table->timestamp('created_at')->useCurrent();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('polls');
    }
};
