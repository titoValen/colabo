<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Event extends Model
{
    protected $table = 'events';
    public $timestamps = false;

    protected $fillable = [
        'title',
        'description',
        'starts_at',
        'group_id',
        'creator_id',
        'status',
        'location_name',
        'location_address',
        'position_x',
        'position_y',
    ];

    protected $casts = [
        'starts_at' => 'datetime',
        'position_x' => 'float',
        'position_y' => 'float',
    ];

    public function creator()
    {
        return $this->belongsTo(User::class, 'creator_id', 'id');
    }

    public function group()
    {
        return $this->belongsTo(Group::class, 'group_id', 'id');
    }

    public function calendarSyncs()
    {
        return $this->hasMany(CalendarSync::class, 'event_id', 'id');
    }

    public function attendances()
    {
        return $this->hasMany(EventAttendance::class, 'event_id');
    }

    public function reminders()
    {
        return $this->hasMany(Reminder::class, 'event_id', 'id');
    }
}
