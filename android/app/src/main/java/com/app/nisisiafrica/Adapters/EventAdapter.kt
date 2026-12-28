package com.app.nisisiafrica.Adapters

import android.annotation.SuppressLint
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ProgressBar
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.RecyclerView
import com.app.nisisiafrica.R
import com.app.nisisiafrica.Utils.EventActions
import com.app.nisisiafrica.data.Model.Event
import com.github.vipulasri.timelineview.TimelineView
import com.google.android.material.button.MaterialButton
import com.google.android.material.card.MaterialCardView
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class EventAdapter(
    private val compact: Boolean = false,
) : RecyclerView.Adapter<EventAdapter.ViewHolder>() {
    private val events = mutableListOf<Event>()

    fun interface OnEventClick {
        fun onClick(event: Event)
    }

    var onEventClick: OnEventClick? = null
    var onReserveClick: OnEventClick? = null

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): ViewHolder {
        val view = LayoutInflater.from(parent.context)
            .inflate(R.layout.item_event_timeline, parent, false)
        return ViewHolder(view, viewType)
    }

    override fun onBindViewHolder(holder: ViewHolder, position: Int) {
        holder.bind(events[position], position)
        com.app.nisisiafrica.Utils.ColorfulCards.apply(holder.itemView.findViewById(R.id.eventCard), position, 1)
    }

    override fun getItemCount() = events.size

    override fun getItemViewType(position: Int): Int {
        return TimelineView.getTimeLineViewType(position, itemCount)
    }

    fun submitList(newEvents: List<Event>) {
        events.clear()
        events.addAll(newEvents)
        notifyDataSetChanged()
    }

    inner class ViewHolder(itemView: View, viewType: Int) : RecyclerView.ViewHolder(itemView) {
        private val tvEventDate: TextView = itemView.findViewById(R.id.tvEventDate)
        private val tvEventTitle: TextView = itemView.findViewById(R.id.tvEventTitle)
        private val tvEventTime: TextView = itemView.findViewById(R.id.tvEventTime)
        private val tvEventPlace: TextView = itemView.findViewById(R.id.tvEventPlace)
        private val tvEventDesc: TextView = itemView.findViewById(R.id.tvEventDesc)
        private val tvProgramTag: TextView = itemView.findViewById(R.id.tvProgramTag)
        private val tvFormatTag: TextView = itemView.findViewById(R.id.tvFormatTag)
        private val tvEventPrice: TextView = itemView.findViewById(R.id.tvEventPrice)
        private val tvEventFootnote: TextView = itemView.findViewById(R.id.tvEventFootnote)
        private val seatsBlock: View = itemView.findViewById(R.id.seatsBlock)
        private val tvSeatsLeft: TextView = itemView.findViewById(R.id.tvSeatsLeft)
        private val tvSeatsPct: TextView = itemView.findViewById(R.id.tvSeatsPct)
        private val seatsProgress: ProgressBar = itemView.findViewById(R.id.seatsProgress)
        private val btnReserve: MaterialButton = itemView.findViewById(R.id.btnReserve)
        private val eventCard: MaterialCardView = itemView.findViewById(R.id.eventCard)
        private val timelineView: TimelineView = itemView.findViewById(R.id.itemDottedLine)

        init {
            timelineView.initLine(viewType)
        }

        @SuppressLint("SetTextI18n")
        fun bind(event: Event, position: Int) {
            val ctx = itemView.context
            val active = ContextCompat.getColor(ctx, R.color.maroon_600)
            timelineView.setMarker(ContextCompat.getDrawable(ctx, R.drawable.marker_active))
            // Same stroke for every segment so the rail reads as one continuous timeline.
            timelineView.setStartLineColor(active, position)
            timelineView.setEndLineColor(active, position)
            timelineView.lineStyle = TimelineView.LineStyle.DASHED
            timelineView.lineWidth =
                (2 * ctx.resources.displayMetrics.density).toInt().coerceAtLeast(2)

            val dateFormat = SimpleDateFormat("d MMM yyyy", Locale.getDefault())
            tvEventDate.text = dateFormat.format(Date(event.date))

            tvEventTitle.text = if (event.title.isNotBlank()) event.title
            else "Session with " + listOf(event.mentorName, event.menteeName)
                .firstOrNull { it.isNotBlank() }.orEmpty()

            // Keep home schedule compact — description only on detail.
            tvEventDesc.visibility = View.GONE

            if (!compact && event.program.isNotBlank()) {
                tvProgramTag.visibility = View.VISIBLE
                tvProgramTag.text = event.program
            } else {
                tvProgramTag.visibility = View.GONE
            }

            val liveEvent = EventActions.isLive(event)
            val liveStatus = EventActions.liveStatus(event)
            val online = "online".equals(event.mode, ignoreCase = true)
            tvFormatTag.text = if (liveEvent) {
                when (liveStatus) {
                    "live" -> "LIVE NOW"
                    "ended" -> "REPLAY"
                    else -> "SCHEDULED LIVE"
                }
            } else if (online) "ONLINE" else "IN PERSON"

            val time = when {
                event.startTime.isNotBlank() && event.endTime.isNotBlank() ->
                    "${event.startTime} – ${event.endTime}"
                event.startTime.isNotBlank() -> event.startTime
                else -> ""
            }
            val place = if (online) {
                if (event.meetingLink.isNotBlank()) "Online meeting" else "Online"
            } else event.location
            val whenWhere = listOf(time, place).filter { it.isNotBlank() }.joinToString(" · ")
            tvEventTime.text = whenWhere
            tvEventTime.visibility = if (whenWhere.isBlank()) View.GONE else View.VISIBLE
            tvEventPlace.visibility = View.GONE
            tvEventPlace.text = place

            if (!compact && event.price.isNotBlank()) {
                tvEventPrice.visibility = View.VISIBLE
                tvEventPrice.text = event.price
            } else {
                tvEventPrice.visibility = View.GONE
            }

            if (liveEvent) {
                seatsBlock.visibility = View.GONE
                tvEventPrice.visibility = View.GONE
                tvEventFootnote.text = when (liveStatus) {
                    "live" -> "Streaming now on Nelsen"
                    "ended" -> "Replay available"
                    else -> "Starts at the scheduled time"
                }
                btnReserve.isEnabled = liveStatus != "live" || event.meetingLink.isNotBlank()
                btnReserve.text = when (liveStatus) {
                    "live" -> "Join live"
                    "ended" -> "Watch replay"
                    else -> "View scheduled live"
                }
            } else if (event.reservedByMe) {
                seatsBlock.visibility = View.GONE
                tvEventFootnote.text = itemView.context.getString(R.string.home_reserved)
                btnReserve.isEnabled = false
                btnReserve.text = itemView.context.getString(R.string.home_reserved)
            } else if (event.seats > 0) {
                seatsBlock.visibility = if (compact) View.GONE else View.VISIBLE
                val left = (event.seats - event.seatsTaken).coerceAtLeast(0)
                val pct = ((event.seatsTaken.toFloat() / event.seats) * 100f).toInt().coerceIn(0, 100)
                tvSeatsLeft.text = itemView.context.getString(R.string.home_seats_left, left)
                tvEventFootnote.text = itemView.context.getString(R.string.home_seats_left, left)
                tvSeatsPct.text = "$pct%"
                seatsProgress.progress = pct
                if (event.eventType != "announcement") {
                    btnReserve.isEnabled = left > 0
                    btnReserve.text = itemView.context.getString(
                        if (left > 0) R.string.home_reserve else R.string.home_full
                    )
                } else {
                    btnReserve.isEnabled = true
                    btnReserve.text = itemView.context.getString(R.string.home_reserve)
                }
            } else {
                seatsBlock.visibility = View.GONE
                tvEventFootnote.text = ""
                btnReserve.isEnabled = true
                btnReserve.text = itemView.context.getString(R.string.home_reserve)
            }

            if (compact) {
                timelineView.visibility = View.GONE
            }

            val open = { onEventClick?.onClick(event) }
            eventCard.setOnClickListener { open() }
            btnReserve.setOnClickListener {
                if (liveEvent) {
                    onEventClick?.onClick(event) ?: EventActions.openLiveViewer(itemView.context, event)
                } else if (event.reservedByMe) {
                    open()
                } else if (event.seats > 0 && event.eventType != "announcement") {
                    onReserveClick?.onClick(event) ?: open()
                } else {
                    open()
                }
            }
        }
    }
}
