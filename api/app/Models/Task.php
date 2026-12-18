<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Task extends Model
{
    protected $fillable = [
        'group_id', 'creator_id', 'title', 'description', 'due_at', 'status',
        'position_x', 'position_y',
    ];

    protected $casts = [
        'due_at' => 'datetime',
        'position_x' => 'float',
        'position_y' => 'float',
    ];

    public function group() { return $this->belongsTo(Group::class); }
    public function creator() { return $this->belongsTo(User::class, 'creator_id'); }
    public function assignees() { return $this->belongsToMany(User::class, 'task_user'); }
    public function subtasks() { return $this->hasMany(Subtask::class)->orderBy('position'); }
}
