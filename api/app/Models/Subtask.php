<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Subtask extends Model
{
    protected $fillable = ['task_id', 'title', 'description', 'due_at', 'status', 'position'];

    protected $casts = ['due_at' => 'datetime', 'position' => 'integer'];

    public function task() { return $this->belongsTo(Task::class); }
    public function assignees() { return $this->belongsToMany(User::class, 'subtask_user'); }
}
